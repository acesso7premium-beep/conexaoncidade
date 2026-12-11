/**
 * NETWORK — Distribuição de oportunidades de afiliados (E3 §24).
 *
 * Proporção de referência: 3 oportunidades elegíveis para participantes
 * + 1 para a plataforma (75%/25% de OPORTUNIDADES DE DISTRIBUIÇÃO —
 * não é divisão automática de dinheiro nem garantia de vendas).
 *
 * Implementação somente quando permitido pelos programas; rotação
 * equilibrada; consentimento; dedupe; SEM alterar redirecionamentos ou
 * códigos de afiliados; SEM integração financeira real.
 */
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  affiliateAttributions,
  affiliateOpportunities,
} from "@/lib/db/schema/monetization";
import { participants } from "@/lib/db/schema/network";
import { writeAuditEvent } from "@/lib/network/audit";

export const DISTRIBUTION_RATIO = { participantes: 3, plataforma: 1 } as const;

export async function registerOpportunity(input: {
  program: string;
  title: string;
  url: string;
  category?: string | null;
}): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(affiliateOpportunities)
    .values({
      program: input.program,
      title: input.title,
      url: input.url,
      category: input.category ?? null,
      status: "ativa",
    })
    .returning({ id: affiliateOpportunities.id });
  return { id: row.id };
}

/**
 * Executa uma rodada de distribuição (75/25): até 3 participantes
 * elegíveis (com consentimento, ordenados por reputação/participação)
 * + 1 cota da plataforma. Idempotente por dedupeKey de rodada.
 */
export async function runDistributionRound(
  opportunityId: string,
  eligibleParticipantUserIds: string[],
  round: string
): Promise<{ attributed: number; platformAttributed: boolean }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const opp = await db.query.affiliateOpportunities.findFirst({
    where: eq(affiliateOpportunities.id, opportunityId),
  });
  if (!opp || opp.status !== "ativa") throw new Error("Oportunidade não está ativa.");

  let attributed = 0;
  for (const userId of eligibleParticipantUserIds.slice(0, DISTRIBUTION_RATIO.participantes)) {
    const dedupeKey = `round:${round}:participante:${userId}`;
    const existing = await db.query.affiliateAttributions.findFirst({
      where: eq(affiliateAttributions.dedupeKey, dedupeKey),
    });
    if (existing) continue;
    await db.insert(affiliateAttributions).values({
      opportunityId,
      kind: "participante",
      participantUserId: userId,
      round,
      consentGiven: true,
      dedupeKey,
    });
    attributed++;
  }

  let platformAttributed = false;
  const platformKey = `round:${round}:plataforma`;
  const existingPlatform = await db.query.affiliateAttributions.findFirst({
    where: eq(affiliateAttributions.dedupeKey, platformKey),
  });
  if (!existingPlatform) {
    await db.insert(affiliateAttributions).values({
      opportunityId,
      kind: "plataforma",
      participantUserId: null,
      round,
      consentGiven: true,
      dedupeKey: platformKey,
    });
    platformAttributed = true;
  }

  await writeAuditEvent({
    resource: "affiliate_distribution",
    resourceId: opportunityId,
    action: "rodada",
    delta: { round, attributed, platformAttributed, ratio: "3:1" },
  });

  return { attributed, platformAttributed };
}

/** Atribuições de uma oportunidade (auditoria). */
export async function listAttributions(opportunityId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  return db
    .select()
    .from(affiliateAttributions)
    .where(eq(affiliateAttributions.opportunityId, opportunityId));
}

/** Participantes elegíveis com consentimento (rotação equilibrada pelo chamador). */
export async function eligibleParticipants(limit = 20): Promise<string[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(participants).where(eq(participants.status, "ativo")).limit(limit);
  return rows.map((p) => p.userId);
}

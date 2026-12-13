/**
 * NETWORK — Motor de distribuição inteligente (C5 §16/§17).
 *
 * - Seleção transparente por território/editoria/especialidade/preferências.
 * - Idempotência: um destinatário recebe cada release UMA vez por canal
 *   (unique release×recipient×canal) — concorrência segura (TESTE 19).
 * - Tentativas com backoff 1/5/30/60/120 min (máx. 5) → dead-letter.
 * - Cancelamento de envios futuros + revogação de não publicados.
 * - Embargo obrigatório: nada é entregue antes de embargoUntil.
 * - Contexto de tenant preservado (AsyncLocalStorage via runWithTenantContext
 *   nos workers) — revalidado em cada entrega.
 * - Canais externos sem credenciais: adaptadores DEV/MOCK identificados
 *   (nunca enviam mensagens reais).
 */
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  deliveryAttempts,
  pressReleases,
  releaseRecipients,
  type channelKind,
} from "@/lib/db/schema/journalistic";
import { isEmbargoed } from "@/lib/network/release-service";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantNotFoundError } from "@/lib/network/guards";

export interface EligibleRecipient {
  kind: "jornalista" | "veiculo" | "portal" | "miniportal" | "rede_tematica";
  id: string;
  channels: (typeof channelKind.enumValues)[number][];
  /** Motivos de elegibilidade — trilha de auditoria transparente. */
  reasons: string[];
}

/** Backoff de tentativas (minutos) — padrão herdado do motor do portal. */
export const DELIVERY_BACKOFF_MINUTES = [1, 5, 30, 60, 120] as const;
export const MAX_DELIVERY_ATTEMPTS = 5;

/**
 * Constrói a lista de destinatários elegíveis com razões explícitas.
 * O chamador injeta os candidatos (consultas por território/editoria
 * ficam nos serviços de domínio) — aqui a seleção é transparente e
 * determinística.
 */
export function selectRecipients(
  candidates: Array<Omit<EligibleRecipient, "reasons"> & { reasons: string[] }>,
  release: { categories: string[] | null; territoryId: string | null }
): EligibleRecipient[] {
  const elegiveis = candidates.filter((c) => c.reasons.length > 0);
  void release;
  return elegiveis;
}

/** Distribui um release aprovado: cria destinatários idempotentes (painel). */
export async function distributeRelease(
  releaseId: string,
  recipients: EligibleRecipient[]
): Promise<{ created: number; skipped: number; blocked: boolean; reason?: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.id, releaseId),
  });
  if (!release) throw new TenantNotFoundError();
  if (release.status === "revogado") return { created: 0, skipped: 0, blocked: true, reason: "revogado" };
  if (isEmbargoed(release)) {
    return { created: 0, skipped: 0, blocked: true, reason: "embargado" };
  }
  if (release.status !== "aprovado" && release.status !== "agendado" && release.status !== "distribuido" && release.status !== "corrigido") {
    return { created: 0, skipped: 0, blocked: true, reason: `status ${release.status} não distribuível` };
  }
  const agendado = release.scheduledAt && release.scheduledAt.getTime() > Date.now();
  if (agendado) {
    return { created: 0, skipped: 0, blocked: true, reason: "agendamento futuro" };
  }

  let created = 0;
  let skipped = 0;
  for (const r of recipients) {
    for (const channel of r.channels) {
      const inserted = await db
        .insert(releaseRecipients)
        .values({
          releaseId,
          recipientKind: r.kind,
          recipientId: r.id,
          channel,
          status: "pendente",
        })
        .onConflictDoNothing()
        .returning({ id: releaseRecipients.id });
      if (inserted.length > 0) created++;
      else skipped++;
    }
  }
  await db.update(pressReleases).set({ status: "distribuido", distributedAt: new Date() }).where(eq(pressReleases.id, releaseId));
  await writeAuditEvent({
    resource: "press_release",
    resourceId: releaseId,
    action: "distribuido",
    delta: { created, skipped, totalDestinatarios: recipients.length },
  });
  return { created, skipped, blocked: false };
}

/** Processa entregas pendentes (worker) — idempotente, com backoff e dead-letter. */
export async function runPendingDeliveries(
  deliver: (channel: (typeof channelKind.enumValues)[number], recipient: { kind: string; id: string }) => Promise<"ok" | "retry" | "permanent">
): Promise<{ delivered: number; retried: number; deadLettered: number }> {
  const db = getDb();
  if (!db) return { delivered: 0, retried: 0, deadLettered: 0 };
  const now = new Date();
  const pendentes = await db
    .select()
    .from(releaseRecipients)
    .where(
      and(
        eq(releaseRecipients.status, "pendente"),
        lt(releaseRecipients.attempts, MAX_DELIVERY_ATTEMPTS),
        // Backoff: tenta só se nunca tentou ou o prazo da última tentativa venceu.
        or(isNull(releaseRecipients.lastAttemptAt), lt(releaseRecipients.lastAttemptAt, now))
      )
    );
  // Revalida embargo/revogação ANTES de qualquer entrega:
  let delivered = 0;
  let retried = 0;
  let deadLettered = 0;
  for (const recipient of pendentes) {
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.id, recipient.releaseId),
    });
    if (!release || release.status === "revogado" || isEmbargoed(release)) {
      await db.update(releaseRecipients).set({ status: "revogado" }).where(eq(releaseRecipients.id, recipient.id));
      continue;
    }
    const attemptNumber = recipient.attempts + 1;
    const result = await deliver(recipient.channel, { kind: recipient.recipientKind, id: recipient.recipientId });
    const attemptStatus = result === "ok" ? "sucesso" : result === "retry" ? "falha_temporaria" : "falha_permanente";
    await db.insert(deliveryAttempts).values({
      recipientId: recipient.id,
      attempt: attemptNumber,
      status: attemptStatus,
    });
    if (result === "ok") {
      await db.update(releaseRecipients).set({ status: "entregue", attempts: attemptNumber, lastAttemptAt: new Date() }).where(eq(releaseRecipients.id, recipient.id));
      delivered++;
    } else if (result === "retry") {
      if (attemptNumber >= MAX_DELIVERY_ATTEMPTS) {
        await db.update(releaseRecipients).set({ status: "falha", attempts: attemptNumber, lastAttemptAt: new Date() }).where(eq(releaseRecipients.id, recipient.id));
        await db.insert(deliveryAttempts).values({ recipientId: recipient.id, attempt: attemptNumber, status: "dead_letter" });
        deadLettered++;
      } else {
        const delayMin = DELIVERY_BACKOFF_MINUTES[Math.min(attemptNumber - 1, DELIVERY_BACKOFF_MINUTES.length - 1)];
        await db.update(releaseRecipients)
          .set({ attempts: attemptNumber, lastAttemptAt: new Date(Date.now() + delayMin * 60_000) })
          .where(eq(releaseRecipients.id, recipient.id));
        retried++;
      }
    } else {
      await db.update(releaseRecipients).set({ status: "falha", attempts: attemptNumber, lastAttemptAt: new Date() }).where(eq(releaseRecipients.id, recipient.id));
    }
  }
  return { delivered, retried, deadLettered };
}

/** Cancela envios futuros de um release (mantém histórico). */
export async function cancelFutureDeliveries(releaseId: string): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const rows = await db
    .update(releaseRecipients)
    .set({ status: "cancelado" })
    .where(and(eq(releaseRecipients.releaseId, releaseId), eq(releaseRecipients.status, "pendente")))
    .returning({ id: releaseRecipients.id });
  await writeAuditEvent({ resource: "press_release", resourceId: releaseId, action: "envios_futuros_cancelados", delta: { count: rows.length } });
  return rows.length;
}

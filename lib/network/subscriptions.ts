/**
 * NETWORK — Assinaturas (E4 §26).
 *
 * Planos PARAMETRIZÁVEIS (valores de homologação — nunca definitivos);
 * registro de assinaturas dos participantes SEM cobrança real; validade
 * e transições de status. Nenhum pagamento, nenhum dado financeiro real.
 */
import { and, eq, lt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  participantSubscriptions,
  subscriptionPlans,
} from "@/lib/db/schema/monetization";
import { writeAuditEvent } from "@/lib/network/audit";

export interface CreatePlanInput {
  key: string;
  name: string;
  priceCents: number;
  periodDays: number;
  features?: string[];
}

export async function createPlan(input: CreatePlanInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(subscriptionPlans)
    .values({
      key: input.key,
      name: input.name,
      priceCents: input.priceCents,
      periodDays: input.periodDays,
      features: input.features ?? [],
      active: true,
    })
    .returning({ id: subscriptionPlans.id });
  return { id: row.id };
}

export async function subscribe(userId: string, planKey: string): Promise<{ id: string; endsAt: Date }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const plan = await db.query.subscriptionPlans.findFirst({
    where: eq(subscriptionPlans.key, planKey),
  });
  if (!plan || !plan.active) throw new Error("Plano indisponível.");
  const endsAt = new Date(Date.now() + plan.periodDays * 86_400_000);
  const [row] = await db
    .insert(participantSubscriptions)
    .values({ userId, planId: plan.id, status: "ativa", endsAt })
    .returning({ id: participantSubscriptions.id });
  await writeAuditEvent({
    actorUserId: userId,
    resource: "subscription",
    resourceId: row.id,
    action: "ativa",
    delta: { planKey }, // SEM valores financeiros processados (registro apenas)
  });
  return { id: row.id, endsAt };
}

/** Expira assinaturas vencidas (job) — transição honesta de status. */
export async function expireSubscriptions(now: Date = new Date()): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const vencidas = await db
    .select({ id: participantSubscriptions.id })
    .from(participantSubscriptions)
    .where(and(eq(participantSubscriptions.status, "ativa"), lt(participantSubscriptions.endsAt, now)));
  for (const v of vencidas) {
    await db.update(participantSubscriptions).set({ status: "vencida" }).where(eq(participantSubscriptions.id, v.id));
  }
  return vencidas.length;
}

export async function listPlans(): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.active, true));
  return rows.map((p) => ({
    key: p.key,
    name: p.name,
    priceCents: p.priceCents, // parametrizável — homologação
    periodDays: p.periodDays,
    features: p.features,
  }));
}

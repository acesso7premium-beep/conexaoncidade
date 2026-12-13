/**
 * NETWORK — Gamificação comunitária (E1 §23).
 *
 * Regras RECUPERADAS do PRT (homologação, configuráveis em
 * `gamification_goals`): meta de 12 compartilhamentos diários, meta de
 * 12 convites semanais, bônus de prioridade a cada 3 compartilhamentos
 * adicionais VÁLIDOS.
 *
 * Antifraude: dedupe por chave; limite de eventos por hora (anti-spam);
 * eventos inválidos marcados (nunca pontuam). NENHUM clique artificial,
 * NENHUMA conta falsa, NENHUMA remuneração exclusiva por recrutamento.
 */
import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  gamificationEvents,
  gamificationGoal as gamificationGoals,
  gamificationScores,
} from "@/lib/db/schema/monetization";
import { writeAuditEvent } from "@/lib/network/audit";

/** Metas de homologação (§23) — configuráveis, nunca definitivas. */
export const DEFAULT_GOALS = [
  { key: "compartilhamentos_diarios", label: "Compartilhamentos diários", target: 12, period: "daily", bonusPoints: 0 },
  { key: "convites_semanais", label: "Convites semanais", target: 12, period: "weekly", bonusPoints: 0 },
  { key: "bonus_extras", label: "Bônus a cada N compartilhamentos extras", target: 3, period: "daily", bonusPoints: 5 },
] as const;

export const MAX_EVENTS_PER_HOUR = 60; // anti-spam (configurável)

export async function seedGamificationGoals(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  let n = 0;
  for (const g of DEFAULT_GOALS) {
    const rows = await db
      .insert(gamificationGoals)
      .values({ key: g.key, label: g.label, target: g.target, period: g.period, bonusPoints: g.bonusPoints })
      .onConflictDoNothing()
      .returning({ key: gamificationGoals.key });
    n += rows.length;
  }
  return n;
}

export interface RecordEventInput {
  userId: string;
  type: "compartilhamento" | "convite";
  targetId?: string | null;
  dedupeKey: string;
}

export interface RecordEventResult {
  recorded: boolean;
  valid: boolean;
  reason?: string;
  points: number;
  bonusApplied: boolean;
}

/** Registra evento com antifraude (dedupe + anti-spam por hora). */
export async function recordGamificationEvent(input: RecordEventInput): Promise<RecordEventResult> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");

  // Antifraude 1: dedupe (evento repetido = inválido, nunca pontua).
  const existing = await db.query.gamificationEvents.findFirst({
    where: eq(gamificationEvents.dedupeKey, input.dedupeKey),
  });
  if (existing) {
    return { recorded: false, valid: false, reason: "duplicado", points: 0, bonusApplied: false };
  }

  // Antifraude 2: limite de eventos por hora (anti-spam).
  const umaHoraAtras = new Date(Date.now() - 3600_000);
  const recentes = await db
    .select({ n: sql<number>`count(*)` })
    .from(gamificationEvents)
    .where(and(eq(gamificationEvents.userId, input.userId), gte(gamificationEvents.occurredAt, umaHoraAtras)));
  if (Number(recentes[0]?.n ?? 0) >= MAX_EVENTS_PER_HOUR) {
    return { recorded: false, valid: false, reason: "limite_horario", points: 0, bonusApplied: false };
  }

  const points = 1;
  await db.insert(gamificationEvents).values({
    userId: input.userId,
    type: input.type,
    targetId: input.targetId ?? null,
    points,
    valid: true,
    dedupeKey: input.dedupeKey,
  });

  // Bônus: a cada N compartilhamentos extras VÁLIDOS (meta bonus_extras).
  let bonusApplied = false;
  if (input.type === "compartilhamento") {
    const goal = await db.query.gamificationGoal.findFirst({
      where: eq(gamificationGoals.key, "bonus_extras"),
    });
    if (goal && goal.active && goal.target > 0) {
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const validosHoje = await db
        .select({ n: sql<number>`count(*)` })
        .from(gamificationEvents)
        .where(
          and(
            eq(gamificationEvents.userId, input.userId),
            eq(gamificationEvents.type, "compartilhamento"),
            eq(gamificationEvents.valid, true),
            gte(gamificationEvents.occurredAt, hoje)
          )
        );
      if (Number(validosHoje[0]?.n ?? 0) % goal.target === 0) {
        bonusApplied = true;
        await db.insert(gamificationEvents).values({
          userId: input.userId,
          type: "compartilhamento",
          targetId: "bonus",
          points: goal.bonusPoints,
          valid: true,
          dedupeKey: `${input.dedupeKey}:bonus`,
        });
      }
    }
  }

  // Materializa score (ranking).
  await db
    .insert(gamificationScores)
    .values({ userId: input.userId, points, level: 1 })
    .onConflictDoUpdate({
      target: gamificationScores.userId,
      set: { points: sql`${gamificationScores.points} + ${points + (bonusApplied ? 5 : 0)}` },
    });

  await writeAuditEvent({
    actorUserId: input.userId,
    resource: "gamification",
    resourceId: input.dedupeKey,
    action: "evento_valido",
    delta: { type: input.type, bonusApplied },
  });

  return { recorded: true, valid: true, points, bonusApplied };
}

/** Progresso das metas (real, derivado de eventos válidos). */
export async function goalProgress(userId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const metas = await db.select().from(gamificationGoals).where(eq(gamificationGoals.active, true));
  const agora = new Date();
  const inicioDia = new Date(agora);
  inicioDia.setHours(0, 0, 0, 0);
  const inicioSemana = new Date(inicioDia.getTime() - inicioDia.getDay() * 86_400_000);

  return Promise.all(
    metas.map(async (m) => {
      const from = m.period === "weekly" ? inicioSemana : inicioDia;
      const tipo: "compartilhamento" | "convite" =
        m.key === "convites_semanais" ? "convite" : "compartilhamento";
      const contagem = await db
        .select({ n: sql<number>`count(*)` })
        .from(gamificationEvents)
        .where(
          and(
            eq(gamificationEvents.userId, userId),
            eq(gamificationEvents.type, tipo),
            eq(gamificationEvents.valid, true),
            gte(gamificationEvents.occurredAt, from)
          )
        );
      return {
        key: m.key,
        label: m.label,
        target: m.target,
        period: m.period,
        atual: Number(contagem[0]?.n ?? 0),
        concluida: Number(contagem[0]?.n ?? 0) >= m.target,
      };
    })
  );
}

/** Ranking (top por pontos — sem exposição de dados pessoais além do necessário). */
export async function ranking(limit = 10): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(gamificationScores)
    .orderBy((t) => sql`${t.points} desc`)
    .limit(limit);
  return rows.map((r) => ({ userId: r.userId, points: r.points, level: r.level }));
}

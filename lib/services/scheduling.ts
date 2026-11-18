/**
 * AGENDAMENTOS EDITORIAIS (PRT 024 FASE E) — serviço + executor.
 *
 * Regras não negociáveis:
 * - NUNCA publica antes do horário agendado (claim atômico + WHERE
 *   scheduled_at <= now; o instante agendado é UTC, digitado pelo
 *   operador no fuso oficial America/Sao_Paulo e preservado p/ auditoria).
 * - Reutiliza processadores existentes: transitionArticle (matriz
 *   canTransition), portão §11 (fidelityGateForPublish — o executor NUNCA
 *   confirma data original; bloqueado → falhou terminal) e fila de
 *   distribuição (acionada pelo próprio transitionArticle ao publicar).
 * - Concorrência: claim atômico (UPDATE ... WHERE status='agendado') +
 *   índice único parcial (no máximo UM agendamento ativo por artigo).
 * - Idempotência/recuperação pós-reboot: claims "publicando" mais velhos
 *   que CLAIM_STALE_MINUTES voltam a "agendado"; antes de publicar o
 *   executor revalida o status do artigo e o publishedAt esperado.
 * - Retentativas limitadas (MAX_ATTEMPTS) com backoff; falhas
 *   não-retryable (portão §11, workflow divergente, permissão) encerram
 *   direto em "falhou" (sem gastar tentativas).
 * - Mudança/cancelamento: reagendar cancela o ativo e cria novo (histórico
 *   preservado); cancelar reverte o artigo agendado para "aprovada" (com
 *   versão + auditoria, mesma contabilidade do transitionArticle).
 * - Ator de sistema dedicado para a publicação automática (e-mail
 *   reservado, provider conexao_id, papel editor_chefe): a auditoria
 *   distingue publicação automática de manual; a AUTORIZAÇÃO humana
 *   aconteceu no momento de agendar (created_by do agendamento).
 */

import { and, eq, gte, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  articles,
  auditLogs,
  scheduledPublications,
} from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";
import { can, canTransition } from "@/lib/auth/permissions";
import { transitionArticle, writeVersion } from "@/lib/services/article-service";
import { fidelityGateForPublish } from "@/lib/admin-bridge/fidelity";

export const SCHEDULE_DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const SCHEDULE_MAX_ATTEMPTS = 5;
export const SCHEDULE_BACKOFF_MINUTES = [1, 5, 30, 60, 120] as const;
export const SCHEDULE_CLAIM_STALE_MINUTES = 10;
/** Folga para comparar publishedAt esperado × agendado (±60s). */
export const SCHEDULE_EXPECTED_AT_TOLERANCE_MS = 60_000;
/** Agendamento mínimo 1 minuto à frente (evita corrida com o executor). */
export const SCHEDULE_MIN_AHEAD_MINUTES = 1;
export const SCHEDULE_SYSTEM_ACTOR_EMAIL = "agendador-automatico@conexaonacidade.local";
export const SCHEDULE_SYSTEM_ACTOR_NAME = "Agendador Automático (executor)";

export type ScheduleStatus =
  (typeof scheduledPublications.$inferSelect)["status"];

interface WriteContext {
  actorId: string;
  actorRole: string;
}

export interface ScheduleServiceResult {
  schedule?: typeof scheduledPublications.$inferSelect;
  error?: string;
}

/* ─────────────────────────── helpers puros ─────────────────────────── */

/** Valida fuso IANA sem depender de banco (Intl). */
export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Valida horário de agendamento: parseável, futuro (≥ minAheadMinutes),
 * dentro da janela de 90 dias (proteção contra erro de digitação).
 */
export function validateScheduleTime(
  value: string | Date | null | undefined,
  now: Date,
  minAheadMinutes: number = SCHEDULE_MIN_AHEAD_MINUTES
): { ok: true; date: Date } | { ok: false; message: string } {
  if (value === null || value === undefined || value === "") {
    return { ok: false, message: "Informe a data e hora do agendamento." };
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { ok: false, message: "Data de agendamento inválida." };
  }
  if (date.getTime() <= now.getTime() + minAheadMinutes * 60_000) {
    return {
      ok: false,
      message: `O agendamento deve estar pelo menos ${minAheadMinutes} minuto(s) no futuro.`,
    };
  }
  const horizon = now.getTime() + 90 * 24 * 60 * 60_000;
  if (date.getTime() > horizon) {
    return {
      ok: false,
      message: "Agendamento máximo de 90 dias à frente.",
    };
  }
  return { ok: true, date };
}

/** Backoff por tentativa (espelho do runner de distribuição). */
export function scheduleBackoffAfter(attempts: number): number {
  const minutes =
    SCHEDULE_BACKOFF_MINUTES[Math.min(Math.max(attempts - 1, 0), SCHEDULE_BACKOFF_MINUTES.length - 1)] ??
    SCHEDULE_BACKOFF_MINUTES[SCHEDULE_BACKOFF_MINUTES.length - 1];
  return minutes * 60_000;
}

/**
 * Classifica erros de transição do executor:
 * - workflow/permissão/ausência → terminal (retry não resolve);
 * - demais → retryable (transitório).
 */
export function classifyTransitionError(message: string): "retryable" | "workflow" | "not_found" {
  if (message === "Notícia não encontrada.") return "not_found";
  if (
    message.includes("não pode executar") ||
    message.includes("não é válida a partir do status") ||
    message === "Banco indisponível."
  ) {
    return "workflow";
  }
  return "retryable";
}

/* ─────────────────────────── auditoria ─────────────────────────── */

async function writeScheduleAudit(
  db: NonNullable<ReturnType<typeof getDb>>,
  actorId: string | null,
  action: string,
  scheduleId: string,
  details: Record<string, unknown>
) {
  await db.insert(auditLogs).values({
    actorId,
    action,
    entityType: "schedule",
    entityId: scheduleId,
    details,
  });
}

/** Ator de sistema do executor — criado uma vez (idempotente). */
async function resolveSystemActor(
  db: NonNullable<ReturnType<typeof getDb>>
): Promise<{ actorId: string; actorRole: string } | null> {
  const existing = await db.query.users.findFirst({
    where: eq(users.email, SCHEDULE_SYSTEM_ACTOR_EMAIL),
  });
  if (existing) return { actorId: existing.id, actorRole: "editor_chefe" };
  try {
    const [row] = await db
      .insert(users)
      .values({
        email: SCHEDULE_SYSTEM_ACTOR_EMAIL,
        name: SCHEDULE_SYSTEM_ACTOR_NAME,
        provider: "conexao_id",
        role: "editor_chefe",
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    if (row) return { actorId: row.id, actorRole: "editor_chefe" };
    const retry = await db.query.users.findFirst({
      where: eq(users.email, SCHEDULE_SYSTEM_ACTOR_EMAIL),
    });
    return retry ? { actorId: retry.id, actorRole: "editor_chefe" } : null;
  } catch {
    return null;
  }
}

/** Cancela agendamentos ativos do artigo (antes de inserir um novo). */
async function supersedeActiveSchedules(
  db: NonNullable<ReturnType<typeof getDb>>,
  articleId: string,
  actorId: string | null,
  note: string
) {
  const active = await db.query.scheduledPublications.findMany({
    where: and(
      eq(scheduledPublications.articleId, articleId),
      or(eq(scheduledPublications.status, "agendado"), eq(scheduledPublications.status, "publicando"))
    ),
  });
  for (const row of active) {
    await db
      .update(scheduledPublications)
      .set({
        status: "cancelado",
        executedAt: new Date(),
        outcomeNote: note,
        updatedBy: actorId,
        updatedAt: new Date(),
      })
      .where(eq(scheduledPublications.id, row.id));
  }
}

/** Contabilidade de mudança de horário no artigo (versão + auditoria). */
async function recordArticleReschedule(
  db: NonNullable<ReturnType<typeof getDb>>,
  actor: WriteContext,
  article: typeof articles.$inferSelect,
  newScheduledAt: Date,
  action: string
) {
  await db
    .update(articles)
    .set({ publishedAt: newScheduledAt, updatedBy: actor.actorId, updatedAt: new Date() })
    .where(eq(articles.id, article.id));
  await writeVersion(db, article.id, actor.actorId, article.title, article.content, {
    status: "agendada",
    acao: action,
    publishedAt: newScheduledAt.toISOString(),
  });
  await db.insert(auditLogs).values({
    actorId: actor.actorId,
    action: `transition:agendar:${action}`,
    entityType: "article",
    entityId: article.id,
    details: { from: "agendada", to: "agendada", publishedAt: newScheduledAt.toISOString() },
  });
}

/* ─────────────────────────── operações ─────────────────────────── */

/**
 * Agenda a publicação de um artigo. Reutiliza transitionArticle("agendar")
 * (canTransition revalida papel E status) e cria a linha de agendamento.
 */
export async function schedulePublication(
  actor: WriteContext,
  input: { articleId: string; scheduledAt: string; timezone?: string },
  now: Date = new Date()
): Promise<ScheduleServiceResult> {
  const db = getDb();
  if (!db) return { error: "Banco indisponível." };

  const time = validateScheduleTime(input.scheduledAt, now);
  if (!time.ok) return { error: time.message };

  const tz = input.timezone?.trim() || SCHEDULE_DEFAULT_TIMEZONE;
  if (!isValidTimeZone(tz)) {
    return { error: "Fuso horário inválido (use um identificador IANA, ex.: America/Sao_Paulo)." };
  }

  const article = await db.query.articles.findFirst({
    where: eq(articles.id, input.articleId),
  });
  if (!article) return { error: "Notícia não encontrada." };

  const allowed = canTransition(actor.actorRole, article.status, "agendar");
  if (!allowed.allowed) return { error: allowed.reason };

  // 1) Transição nativa (status → agendada, publishedAt = horário, versão, auditoria).
  const transition = await transitionArticle(actor, article.id, "agendar", {
    scheduledAt: time.date.toISOString(),
  });
  if (transition.error) return { error: transition.error };

  // 2) Substitui agendamentos ativos anteriores (índice único garante 1 ativo).
  await supersedeActiveSchedules(
    db,
    article.id,
    actor.actorId,
    "Substituído por reagendamento."
  );

  // 3) Cria o agendamento ativo.
  const [row] = await db
    .insert(scheduledPublications)
    .values({
      articleId: article.id,
      scheduledAt: time.date,
      timezone: tz,
      status: "agendado",
      createdBy: actor.actorId,
      updatedBy: actor.actorId,
    })
    .returning();

  await writeScheduleAudit(db, actor.actorId, "schedule:create", row.id, {
    articleId: article.id,
    scheduledAt: time.date.toISOString(),
    timezone: tz,
  });

  return { schedule: row };
}

/** Cancela agendamento ATIVO (agendado) e reverte o artigo para "aprovada". */
export async function cancelSchedule(
  actor: WriteContext,
  scheduleId: string,
  reason?: string,
  now: Date = new Date()
): Promise<ScheduleServiceResult> {
  const db = getDb();
  if (!db) return { error: "Banco indisponível." };
  if (!can(actor.actorRole, "agendar")) {
    return { error: "Sem permissão para cancelar agendamentos." };
  }

  const schedule = await db.query.scheduledPublications.findFirst({
    where: eq(scheduledPublications.id, scheduleId),
  });
  if (!schedule) return { error: "Agendamento não encontrado." };
  if (schedule.status === "publicando") {
    return { error: "Publicação em andamento — aguarde o desfecho do executor." };
  }
  if (schedule.status !== "agendado") {
    return { error: `Agendamento já encerrado (status atual: ${schedule.status}).` };
  }

  const article = await db.query.articles.findFirst({
    where: eq(articles.id, schedule.articleId),
  });
  if (!article) return { error: "Notícia não encontrada." };

  const [updated] = await db
    .update(scheduledPublications)
    .set({
      status: "cancelado",
      executedAt: now,
      outcomeNote: reason?.trim() ? `Cancelado: ${reason.trim()}` : "Cancelado pelo operador.",
      updatedBy: actor.actorId,
      updatedAt: now,
    })
    .where(eq(scheduledPublications.id, scheduleId))
    .returning();

  // Reverte o artigo agendado → aprovada (com versão + auditoria).
  if (article.status === "agendada") {
    await db
      .update(articles)
      .set({ status: "aprovada", publishedAt: null, updatedBy: actor.actorId, updatedAt: now })
      .where(eq(articles.id, article.id));
    await writeVersion(db, article.id, actor.actorId, article.title, article.content, {
      status: "aprovada",
      acao: "cancelar_agendamento",
    });
    await db.insert(auditLogs).values({
      actorId: actor.actorId,
      action: "transition:cancelar_agendamento",
      entityType: "article",
      entityId: article.id,
      details: { from: "agendada", to: "aprovada", scheduleId },
    });
  }

  await writeScheduleAudit(db, actor.actorId, "schedule:cancel", scheduleId, {
    articleId: article.id,
    reason: reason?.trim() || null,
  });

  return { schedule: updated };
}

/**
 * Reagenda (agendado ou falhou). Cancela a linha anterior, atualiza o
 * horário no artigo (versão + auditoria) e cria novo agendamento.
 */
export async function reschedulePublication(
  actor: WriteContext,
  scheduleId: string,
  newScheduledAt: string,
  now: Date = new Date()
): Promise<ScheduleServiceResult> {
  const db = getDb();
  if (!db) return { error: "Banco indisponível." };
  if (!can(actor.actorRole, "agendar")) {
    return { error: "Sem permissão para reagendar." };
  }

  const time = validateScheduleTime(newScheduledAt, now);
  if (!time.ok) return { error: time.message };

  const schedule = await db.query.scheduledPublications.findFirst({
    where: eq(scheduledPublications.id, scheduleId),
  });
  if (!schedule) return { error: "Agendamento não encontrado." };
  if (schedule.status !== "agendado" && schedule.status !== "falhou") {
    return { error: `Não é possível reagendar um agendamento com status "${schedule.status}".` };
  }

  const article = await db.query.articles.findFirst({
    where: eq(articles.id, schedule.articleId),
  });
  if (!article) return { error: "Notícia não encontrada." };
  if (article.status !== "agendada") {
    return {
      error: `A notícia não está mais agendada (status atual: ${article.status}).`,
    };
  }

  // 1) Encerra a linha anterior (preserva tentativas/erros no histórico).
  const note =
    schedule.status === "falhou"
      ? "Substituído por reagendamento após falha."
      : "Substituído por reagendamento.";
  await db
    .update(scheduledPublications)
    .set({
      status: "cancelado",
      executedAt: now,
      outcomeNote: note,
      updatedBy: actor.actorId,
      updatedAt: now,
    })
    .where(eq(scheduledPublications.id, scheduleId));

  // 2) Atualiza o horário no artigo (mesma contabilidade do workflow).
  await recordArticleReschedule(db, actor, article, time.date, "reagendar");

  // 3) Garante nenhum outro ativo e cria a nova linha.
  await supersedeActiveSchedules(db, article.id, actor.actorId, "Substituído por reagendamento.");
  const [row] = await db
    .insert(scheduledPublications)
    .values({
      articleId: article.id,
      scheduledAt: time.date,
      timezone: schedule.timezone,
      status: "agendado",
      createdBy: actor.actorId,
      updatedBy: actor.actorId,
    })
    .returning();

  await writeScheduleAudit(db, actor.actorId, "schedule:reschedule", row.id, {
    articleId: article.id,
    previousScheduleId: scheduleId,
    scheduledAt: time.date.toISOString(),
  });

  return { schedule: row };
}

/* ─────────────────────────── executor ─────────────────────────── */

export interface RunDueResult {
  processed: number;
  published: number;
  failed: number;
  cancelled: number;
}

/**
 * Executor: publica agendamentos vencidos. Chamado pelo runner local
 * (npx tsx lib/jobs/scheduler-runner.ts) — produção exigirá cron
 * autorizado no deploy (fora do escopo local desta fase).
 *
 * - claim atômico impede dois runners de publicarem o mesmo agendamento;
 * - claims velhos ("publicando" há > 10 min) voltam a "agendado"
 *   (recuperação pós-reboot — nunca duplica publicação);
 * - NUNCA publica antes do horário (scheduledAt <= now);
 * - revalida workflow antes de publicar (divergência → encerra honesto);
 * - portão §11: sem data original coerente → falhou terminal (nunca inventa).
 */
export async function runDuePublications(
  now: Date = new Date(),
  limit = 20
): Promise<RunDueResult> {
  const db = getDb();
  if (!db) return { processed: 0, published: 0, failed: 0, cancelled: 0 };

  // Recuperação pós-reboot: claims órfãos voltam para a fila.
  const staleBefore = new Date(now.getTime() - SCHEDULE_CLAIM_STALE_MINUTES * 60_000);
  await db
    .update(scheduledPublications)
    .set({ status: "agendado", claimedAt: null, updatedAt: now })
    .where(
      and(
        eq(scheduledPublications.status, "publicando"),
        isNotNull(scheduledPublications.claimedAt),
        lte(scheduledPublications.claimedAt, staleBefore)
      )
    );

  const due = await db.query.scheduledPublications.findMany({
    where: and(
      eq(scheduledPublications.status, "agendado"),
      lte(scheduledPublications.scheduledAt, now),
      or(isNull(scheduledPublications.nextRetryAt), lte(scheduledPublications.nextRetryAt, now))
    ),
    orderBy: [scheduledPublications.scheduledAt],
    limit,
  });

  const result: RunDueResult = { processed: due.length, published: 0, failed: 0, cancelled: 0 };

  for (const schedule of due) {
    // Claim atômico — se outra instância venceu, devolve 0 linhas.
    const claimed = await db
      .update(scheduledPublications)
      .set({ status: "publicando", claimedAt: now, updatedAt: now })
      .where(
        and(eq(scheduledPublications.id, schedule.id), eq(scheduledPublications.status, "agendado"))
      )
      .returning({ id: scheduledPublications.id });
    if (claimed.length === 0) continue;

    const article = await db.query.articles.findFirst({
      where: eq(articles.id, schedule.articleId),
    });
    if (!article) {
      await finishSchedule(db, schedule.id, "falhou", now, {
        lastError: "Notícia não encontrada no momento da publicação.",
        outcomeNote: "Artigo removido — agendamento encerrado sem publicar.",
        retryable: false,
      });
      result.failed += 1;
      continue;
    }

    // 1) Já publicada por outro fluxo → encerra sem republicar (idempotente).
    if (article.status === "publicada" || article.status === "atualizada") {
      await finishSchedule(db, schedule.id, "publicado", now, {
        outcomeNote: "Já estava publicada por outro fluxo — agendamento encerrado sem republicar.",
      });
      result.cancelled += 1;
      continue;
    }

    // 2) Workflow divergente (nunca publica fora do estado agendada).
    if (article.status !== "agendada") {
      await finishSchedule(db, schedule.id, "cancelado", now, {
        outcomeNote: `Workflow da notícia mudou para "${article.status}" antes do horário — encerrado sem publicar.`,
      });
      result.cancelled += 1;
      continue;
    }

    // 3) Horário divergente no artigo (agendamento nativo mudou) → encerra.
    const expected = schedule.scheduledAt.getTime();
    const actual = article.publishedAt ? new Date(article.publishedAt).getTime() : NaN;
    if (Number.isNaN(actual) || Math.abs(actual - expected) > SCHEDULE_EXPECTED_AT_TOLERANCE_MS) {
      await finishSchedule(db, schedule.id, "cancelado", now, {
        outcomeNote:
          "Horário do artigo difere do agendamento (mudança no fluxo nativo) — encerrado sem publicar.",
      });
      result.cancelled += 1;
      continue;
    }

    // 4) Portão §11 — o executor NUNCA confirma data original.
    const gate = fidelityGateForPublish(article.originalPublishedAt, null);
    if (!gate.ok) {
      await finishSchedule(db, schedule.id, "falhou", now, {
        lastError: gate.message ?? "Portão §11 bloqueou a publicação.",
        outcomeNote: "Portão §11 (data original) — exige confirmação humana; sem retentativas.",
        retryable: false,
      });
      result.failed += 1;
      continue;
    }

    // 5) Publica via processador existente (revalida canTransition internamente).
    const system = await resolveSystemActor(db);
    if (!system) {
      await failRetryable(db, schedule.id, now, "Falha ao resolver ator de sistema do executor.");
      result.failed += 1;
      continue;
    }

    let transition: Awaited<ReturnType<typeof transitionArticle>>;
    try {
      transition = await transitionArticle(
        { actorId: system.actorId, actorRole: system.actorRole },
        article.id,
        "publicar"
      );
    } catch (error) {
      // Exceção transitória (ex.: falha de rede/banco) — retry com backoff;
      // o cron + recuperação de claim garantem a próxima tentativa.
      const message = error instanceof Error ? error.message : "Erro desconhecido.";
      await failRetryable(db, schedule.id, now, message);
      result.failed += 1;
      continue;
    }

    if (transition.error) {
      const retryable = classifyTransitionError(transition.error) === "retryable";
      if (!retryable) {
        await finishSchedule(db, schedule.id, "falhou", now, {
          lastError: transition.error,
          outcomeNote: "Falha de workflow — encerrado sem publicar.",
          retryable: false,
        });
        result.failed += 1;
        continue;
      }
      await failRetryable(db, schedule.id, now, transition.error);
      result.failed += 1;
      continue;
    }

    await finishSchedule(db, schedule.id, "publicado", now, {
      outcomeNote: "Publicada pelo executor no horário agendado.",
      actorId: system.actorId,
    });
    result.published += 1;
  }

  return result;
}

/** Desfecho terminal (publicado/falhou/cancelado) com auditoria. */
async function finishSchedule(
  db: NonNullable<ReturnType<typeof getDb>>,
  scheduleId: string,
  status: "publicado" | "falhou" | "cancelado",
  now: Date,
  opts: {
    lastError?: string;
    outcomeNote?: string;
    actorId?: string | null;
    retryable?: boolean;
  }
) {
  await db
    .update(scheduledPublications)
    .set({
      status,
      executedAt: now,
      claimedAt: null,
      lastError: opts.lastError ?? null,
      outcomeNote: opts.outcomeNote ?? null,
      nextRetryAt: null,
      updatedAt: now,
    })
    .where(eq(scheduledPublications.id, scheduleId));
  await writeScheduleAudit(db, opts.actorId ?? null, `schedule:${status}`, scheduleId, {
    executedAt: now.toISOString(),
    outcomeNote: opts.outcomeNote ?? null,
    lastError: opts.lastError ?? null,
  });
}

/** Falha retryable: backoff + tentativa; esgota → dead letter (falhou). */
async function failRetryable(
  db: NonNullable<ReturnType<typeof getDb>>,
  scheduleId: string,
  now: Date,
  message: string
) {
  const schedule = await db.query.scheduledPublications.findFirst({
    where: eq(scheduledPublications.id, scheduleId),
  });
  if (!schedule) return;
  const nextAttempts = schedule.attempts + 1;
  if (nextAttempts >= SCHEDULE_MAX_ATTEMPTS) {
    await finishSchedule(db, scheduleId, "falhou", now, {
      lastError: `${message} (tentativas esgotadas — dead letter).`,
      outcomeNote: "Tentativas esgotadas — revisão humana necessária.",
      retryable: false,
    });
    return;
  }
  await db
    .update(scheduledPublications)
    .set({
      status: "agendado",
      claimedAt: null,
      attempts: nextAttempts,
      lastError: message,
      nextRetryAt: new Date(now.getTime() + scheduleBackoffAfter(nextAttempts)),
      updatedAt: now,
    })
    .where(eq(scheduledPublications.id, scheduleId));
}

/* ─────────────────────────── listagem (calendário) ─────────────────────────── */

export async function listSchedules(params: {
  status?: string;
  from?: string;
  to?: string;
  articleId?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: (typeof scheduledPublications.$inferSelect & {
    article: { id: string; title: string; slug: string; status: string } | null;
    createdByName: string | null;
    updatedByName: string | null;
  })[];
  total: number;
  page: number;
  pages: number;
}> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 30));
  const db = getDb();
  if (!db) return { items: [], total: 0, page, pages: 1 };

  const conditions = [];
  if (params.status) {
    const statuses = params.status.split(",").filter(Boolean) as ScheduleStatus[];
    if (statuses.length > 0) {
      conditions.push(inArray(scheduledPublications.status, statuses));
    }
  }
  if (params.articleId) conditions.push(eq(scheduledPublications.articleId, params.articleId));
  if (params.from) {
    const from = new Date(params.from);
    if (!Number.isNaN(from.getTime())) {
      conditions.push(gte(scheduledPublications.scheduledAt, from));
    }
  }
  if (params.to) {
    const to = new Date(params.to);
    if (!Number.isNaN(to.getTime())) {
      conditions.push(lte(scheduledPublications.scheduledAt, to));
    }
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, total] = await Promise.all([
    db.query.scheduledPublications.findMany({
      where,
      with: {
        article: {
          columns: { id: true, title: true, slug: true, status: true },
        },
        createdByUser: { columns: { name: true } },
        updatedByUser: { columns: { name: true } },
      },
      orderBy: [scheduledPublications.scheduledAt],
      limit,
      offset: (page - 1) * limit,
    }),
    db.$count(scheduledPublications, where),
  ]);

  return {
    items: rows.map((r) => ({
      ...r,
      article: r.article,
      createdByName: r.createdByUser?.name ?? null,
      updatedByName: r.updatedByUser?.name ?? null,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

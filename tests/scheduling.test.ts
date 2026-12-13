/**
 * AGENDAMENTOS (PRT 024 FASE E) — testes do serviço + executor.
 *
 * - Unitários (sempre executam): validação de horário/fuso, backoff,
 *   classificação de erros do executor.
 * - Integração (banco local do lab, dados DESCARTÁVEIS com tag única):
 *   agenda/publica/cancela/reagenda, nunca-publica-antes-do-horário,
 *   portão §11, claim atômico, recuperação pós-reboot, retry gating,
 *   workflow divergente. Limpeza total no afterAll (só o que este
 *   arquivo criou).
 */
import { and, eq, inArray } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { articles, auditLogs, scheduledPublications } from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";
import {
  createArticle,
  slugify,
  transitionArticle,
} from "@/lib/services/article-service";
import {
  classifyTransitionError,
  isValidTimeZone,
  listSchedules,
  scheduleBackoffAfter,
  schedulePublication,
  cancelSchedule,
  reschedulePublication,
  runDuePublications,
  validateScheduleTime,
  SCHEDULE_BACKOFF_MINUTES,
  SCHEDULE_MAX_ATTEMPTS,
} from "@/lib/services/scheduling";

/* ─────────────────────────── unitários puros ─────────────────────────── */

describe("scheduling — helpers puros (sem banco)", () => {
  const NOW = new Date("2026-11-18T12:00:00.000Z");

  it("validateScheduleTime rejeita ausente/inválido/passado/futuro-distante", () => {
    expect(validateScheduleTime(null, NOW).ok).toBe(false);
    expect(validateScheduleTime("", NOW).ok).toBe(false);
    expect(validateScheduleTime("não-é-data", NOW).ok).toBe(false);
    expect(validateScheduleTime("2026-11-18T12:00:30Z", NOW).ok).toBe(false); // < 1 min
    expect(validateScheduleTime("2026-11-18T11:00:00Z", NOW).ok).toBe(false); // passado
    const far = new Date(NOW.getTime() + 91 * 24 * 60 * 60 * 1000);
    expect(validateScheduleTime(far.toISOString(), NOW).ok).toBe(false); // > 90 dias
  });

  it("validateScheduleTime aceita futuro válido (≥1 min)", () => {
    const result = validateScheduleTime("2026-11-18T12:10:00Z", NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.date.toISOString()).toBe("2026-11-18T12:10:00.000Z");
  });

  it("isValidTimeZone aceita IANA válido e rejeita inválido", () => {
    expect(isValidTimeZone("America/Sao_Paulo")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Fuso/Invalido")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("backoff segue 1/5/30/60/120 e trava no máximo", () => {
    expect(scheduleBackoffAfter(1)).toBe(1 * 60_000);
    expect(scheduleBackoffAfter(2)).toBe(5 * 60_000);
    expect(scheduleBackoffAfter(3)).toBe(30 * 60_000);
    expect(scheduleBackoffAfter(4)).toBe(60 * 60_000);
    expect(scheduleBackoffAfter(5)).toBe(120 * 60_000);
    expect(scheduleBackoffAfter(99)).toBe(120 * 60_000);
    expect(SCHEDULE_BACKOFF_MINUTES).toEqual([1, 5, 30, 60, 120]);
    expect(SCHEDULE_MAX_ATTEMPTS).toBe(5);
  });

  it("classifica erros de transição do executor", () => {
    expect(classifyTransitionError("Notícia não encontrada.")).toBe("not_found");
    expect(classifyTransitionError('O perfil X não pode executar "publicar".')).toBe("workflow");
    expect(classifyTransitionError('Ação "publicar" não é válida a partir do status "em_revisao".')).toBe(
      "workflow"
    );
    expect(classifyTransitionError("Banco indisponível.")).toBe("workflow");
    expect(classifyTransitionError("connection reset")).toBe("retryable");
  });
});

/* ─────────────────────────── integração (lab) ─────────────────────────── */

loadEnv({ path: ".env.local" });
const HAS_DB = Boolean(process.env.DATABASE_URL);
const dbSuite = HAS_DB ? describe : describe.skip;

dbSuite("scheduling — executor no banco do lab (dados descartáveis)", () => {
  const TAG = `fasee-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const actor = { actorId: "", actorRole: "editor_chefe" };
  const articleIds: string[] = [];

  async function createApprovedArticle(
    title: string,
    originalPublishedAt: string | null
  ): Promise<string> {
    const created = await createArticle(actor, {
      title,
      slug: slugify(`${title} ${TAG}`),
      content: "<p>Conteúdo demonstrativo descartável de teste.</p>",
      summaryPoints: ["Ponto um.", "Ponto dois.", "Ponto três."],
      originalPublishedAt,
    });
    if (created.errors || !created.article) {
      throw new Error(`Falha ao criar artigo de teste: ${JSON.stringify(created.errors)}`);
    }
    articleIds.push(created.article.id);
    const approved = await transitionArticle(actor, created.article.id, "aprovar");
    if (approved.error) throw new Error(`Falha ao aprovar: ${approved.error}`);
    return created.article.id;
  }

  async function schedule(
    articleId: string,
    at: Date
  ): Promise<string> {
    const result = await schedulePublication(actor, {
      articleId,
      scheduledAt: at.toISOString(),
      timezone: "America/Sao_Paulo",
    });
    if (result.error || !result.schedule) {
      throw new Error(`Falha ao agendar: ${result.error}`);
    }
    return result.schedule.id;
  }

  /** Remove o artigo do teste (cascata apaga agendamentos) — isola cada caso. */
  async function cleanupArticle(articleId: string) {
    const db = getDb();
    if (db) await db.delete(articles).where(eq(articles.id, articleId));
  }

  beforeAll(async () => {
    const db = getDb();
    if (!db) throw new Error("Banco indisponível no teste de integração.");
    const [row] = await db
      .insert(users)
      .values({
        email: `${TAG}@teste.com`,
        name: "Operador de Teste FASE E",
        provider: "conexao_id",
        role: "editor_chefe",
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    const found =
      row ?? (await db.query.users.findFirst({ where: eq(users.email, `${TAG}@teste.com`) }));
    if (!found) throw new Error("Falha ao criar usuário de teste.");
    actor.actorId = found.id;
  });

  afterAll(async () => {
    const db = getDb();
    if (!db) return;
    if (articleIds.length > 0) {
      await db.delete(articles).where(inArray(articles.id, articleIds));
    }
    await db.delete(auditLogs).where(
      and(
        eq(auditLogs.entityType, "schedule"),
        eq(auditLogs.actorId, actor.actorId || "")
      )
    );
    await db.delete(users).where(eq(users.id, actor.actorId));
  });

  it("agenda: artigo vira agendada com publishedAt = horário e 1 agendamento ativo", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Agendamento básico", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("agendada");
    expect(article?.publishedAt?.getTime()).toBe(at.getTime());

    const list = await listSchedules({ articleId, status: "agendado" });
    expect(list.items.length).toBe(1);
    expect(list.items[0].id).toBe(scheduleId);
    expect(list.items[0].article?.title).toContain("Agendamento básico");
    expect(list.items[0].timezone).toBe("America/Sao_Paulo");
    await cleanupArticle(articleId);
  });

  it("NUNCA publica antes do horário", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Nunca antes da hora", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 5 * 60_000);
    const scheduleId = await schedule(articleId, at);

    const result = await runDuePublications(new Date(at.getTime() - 60_000));
    expect(result.processed).toBe(0);
    expect(result.published).toBe(0);

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("agendada");
    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("agendado");
    expect(sched?.executedAt).toBeNull();
    await cleanupArticle(articleId);
  });

  it("publica no horário: artigo publicada, agendamento publicado com executedAt", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Publica no horário", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    const result = await runDuePublications(new Date(at.getTime() + 1_000));
    expect(result.published).toBe(1);
    expect(result.failed).toBe(0);

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("publicada");
    expect(article?.publishedAt).not.toBeNull();

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("publicado");
    expect(sched?.executedAt).not.toBeNull();
    expect(sched?.attempts).toBe(0);

    const audit = await db.query.auditLogs.findMany({
      where: and(eq(auditLogs.entityType, "schedule"), eq(auditLogs.entityId, scheduleId)),
    });
    expect(audit.map((a) => a.action)).toContain("schedule:publicado");
    await cleanupArticle(articleId);
  });

  it("portão §11: sem data original → falhou terminal (sem retentativas)", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Portão bloqueia", null);
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    const result = await runDuePublications(new Date(at.getTime() + 1_000));
    expect(result.failed).toBe(1);
    expect(result.published).toBe(0);

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("agendada"); // nunca publicou

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("falhou");
    expect(sched?.lastError).toContain("§11");
    expect(sched?.attempts).toBe(0);
    expect(sched?.nextRetryAt).toBeNull();
    await cleanupArticle(articleId);
  });

  it("cancelamento reverte o artigo para aprovada e encerra o agendamento", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Cancelamento", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 10 * 60_000);
    const scheduleId = await schedule(articleId, at);

    const result = await cancelSchedule(actor, scheduleId, "Mudou de ideia");
    expect(result.error).toBeUndefined();
    expect(result.schedule?.status).toBe("cancelado");

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("aprovada");
    expect(article?.publishedAt).toBeNull();
    await cleanupArticle(articleId);
  });

  it("reagendamento substitui o ativo, preserva histórico e atualiza publishedAt", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Reagendamento", "2026-11-17T09:00:00Z");
    const first = new Date(Date.now() + 10 * 60_000);
    const scheduleId = await schedule(articleId, first);

    const second = new Date(Date.now() + 30 * 60_000);
    const result = await reschedulePublication(actor, scheduleId, second.toISOString());
    expect(result.error).toBeUndefined();
    expect(result.schedule?.id).not.toBe(scheduleId);
    expect(result.schedule?.status).toBe("agendado");

    const old = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(old?.status).toBe("cancelado");

    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("agendada");
    expect(article?.publishedAt?.getTime()).toBe(second.getTime());

    const actives = await db.query.scheduledPublications.findMany({
      where: and(
        eq(scheduledPublications.articleId, articleId),
        eq(scheduledPublications.status, "agendado")
      ),
    });
    expect(actives.length).toBe(1);
    await cleanupArticle(articleId);
  });

  it("permissão: editor (rank 4) não consegue agendar", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Permissão bloqueada", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const result = await schedulePublication(
      { actorId: actor.actorId, actorRole: "editor" },
      { articleId, scheduledAt: at.toISOString() }
    );
    expect(result.error).toContain("não pode executar");
    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("aprovada"); // nada mudou
    await cleanupArticle(articleId);
  });

  it("recuperação pós-reboot: claim órfão volta a agendado (sem duplicar)", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Recuperação de claim", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 5 * 60_000);
    const scheduleId = await schedule(articleId, at);

    // Simula um executor que morreu no meio da publicação há 15 min.
    await db
      .update(scheduledPublications)
      .set({ status: "publicando", claimedAt: new Date(Date.now() - 15 * 60_000) })
      .where(eq(scheduledPublications.id, scheduleId));

    await runDuePublications(new Date());

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("agendado");
    expect(sched?.claimedAt).toBeNull();
    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("agendada"); // não publicou fora do horário
    await cleanupArticle(articleId);
  });

  it("claim concorrente: linha publicando recente não é reprocessada", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Concorrência", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    // Outro runner reivindicou AGORA (claim fresco).
    await db
      .update(scheduledPublications)
      .set({ status: "publicando", claimedAt: new Date() })
      .where(eq(scheduledPublications.id, scheduleId));

    const result = await runDuePublications(new Date(at.getTime() + 1_000));
    expect(result.processed).toBe(0);

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("publicando"); // intacto (dono do claim decide)
    await cleanupArticle(articleId);
  });

  it("retry gating: nextRetryAt futuro impede nova tentativa imediata", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Retry gating", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    // Estado pós-falha retryable: vencido, mas com próxima tentativa agendada.
    await db
      .update(scheduledPublications)
      .set({
        scheduledAt: new Date(Date.now() - 60_000),
        attempts: 1,
        nextRetryAt: new Date(Date.now() + 5 * 60_000),
      })
      .where(eq(scheduledPublications.id, scheduleId));

    const result = await runDuePublications(new Date());
    expect(result.processed).toBe(0);
    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("agendado");
    expect(sched?.attempts).toBe(1);
    await cleanupArticle(articleId);
  });

  it("workflow divergente: artigo fora de agendada encerra sem publicar", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Divergência de workflow", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 2 * 60_000);
    const scheduleId = await schedule(articleId, at);

    // Alguém arquivou a matéria antes do horário.
    await transitionArticle(actor, articleId, "arquivar");

    const result = await runDuePublications(new Date(at.getTime() + 1_000));
    expect(result.published).toBe(0);

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("cancelado");
    expect(sched?.outcomeNote).toContain("Workflow");
    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    expect(article?.status).toBe("arquivada");
    await cleanupArticle(articleId);
  });

  it("publicada manualmente antes do horário → encerra sem republicar", async () => {
    const db = getDb()!;
    const articleId = await createApprovedArticle("Publicada manualmente", "2026-11-17T09:00:00Z");
    const at = new Date(Date.now() + 3 * 60_000);
    const scheduleId = await schedule(articleId, at);

    // Publicador publicou manualmente antes do horário agendado.
    const manual = await transitionArticle(actor, articleId, "publicar");
    expect(manual.error).toBeUndefined();

    const result = await runDuePublications(new Date(at.getTime() + 1_000));
    expect(result.published).toBe(0);
    expect(result.cancelled).toBe(1);

    const sched = await db.query.scheduledPublications.findFirst({
      where: eq(scheduledPublications.id, scheduleId),
    });
    expect(sched?.status).toBe("publicado");
    expect(sched?.outcomeNote).toContain("sem republicar");
    await cleanupArticle(articleId);
  });
});

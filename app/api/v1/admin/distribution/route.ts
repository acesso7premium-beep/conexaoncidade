import { and, desc, eq, isNull, lte, inArray, or } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import {
  articleTranslations,
  distributionAudit,
  distributionChannels,
  distributionJobs,
} from "@/lib/db/schema/distribution";
import { webstories } from "@/lib/db/schema/media";
import { enqueueDistributionJob } from "@/lib/jobs";

const CHANNELS = [
  "webstory",
  "translate_en",
  "translate_es",
  "facebook",
  "instagram",
  "whatsapp",
  "telegram",
  "linkedin",
  "x",
  "conexao_id",
  "conexao_post",
] as const;

/** GET — configuração global + status de distribuição das notícias recentes. */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco indisponível.", 503);

  const channels = await db.query.distributionChannels.findMany({
    orderBy: [distributionChannels.channel],
  });

  const jobs = await db.query.distributionJobs.findMany({
    with: { article: true },
    orderBy: [desc(distributionJobs.updatedAt)],
    limit: 200,
  });

  return ok({ channels, jobs });
}

/** POST — ações: atualizar modo de canal · reenviar job · regenerar tradução/story. */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco indisponível.", 503);

  const action = String(form.get("action") ?? "");

  if (action === "set_channel_mode") {
    const channel = String(form.get("channel") ?? "");
    const mode = String(form.get("mode") ?? "");
    if (!CHANNELS.includes(channel as (typeof CHANNELS)[number]) || !["off", "manual", "auto"].includes(mode)) {
      return apiError("invalid_input", "Canal ou modo inválido.", 400);
    }
    await db
      .update(distributionChannels)
      .set({ mode, updatedBy: session.userId, updatedAt: new Date() })
      .where(eq(distributionChannels.channel, channel));
    await db.insert(distributionAudit).values({
      articleId: null,
      action: `channel_mode:${channel}=${mode}`,
      actorId: session.userId,
    });
    return ok({ ok: true });
  }

  if (action === "retry_job") {
    const jobId = String(form.get("job_id") ?? "");
    const job = await db.query.distributionJobs.findFirst({ where: eq(distributionJobs.id, jobId) });
    if (!job) return apiError("not_found", "Job não encontrado.", 404);
    await db
      .update(distributionJobs)
      .set({ status: "pendente", attempts: 0, nextRetryAt: null, error: null, updatedAt: new Date() })
      .where(eq(distributionJobs.id, jobId));
    await db.insert(distributionAudit).values({
      jobId,
      articleId: job.articleId,
      action: "retry",
      actorId: session.userId,
    });
    return ok({ ok: true });
  }

  if (action === "regenerate") {
    const articleId = String(form.get("article_id") ?? "");
    const channel = String(form.get("channel") ?? "");
    if (!CHANNELS.includes(channel as (typeof CHANNELS)[number])) {
      return apiError("invalid_input", "Canal inválido.", 400);
    }
    const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
    if (!article) return apiError("not_found", "Notícia não encontrada.", 404);

    // Remove artefato anterior e re-enfileira (idempotente por UNIQUE)
    if (channel === "translate_en" || channel === "translate_es") {
      const lang = channel === "translate_en" ? "en" : "es";
      await db
        .delete(articleTranslations)
        .where(and(eq(articleTranslations.articleId, articleId), eq(articleTranslations.language, lang)));
    }
    if (channel === "webstory") {
      const story = await db.query.webstories.findFirst({ where: eq(webstories.articleId, articleId) });
      if (story) {
        await db.delete(webstories).where(eq(webstories.id, story.id));
      }
    }
    await db
      .update(distributionJobs)
      .set({ status: "pendente", attempts: 0, nextRetryAt: null, error: null, updatedAt: new Date() })
      .where(and(eq(distributionJobs.articleId, articleId), eq(distributionJobs.channel, channel)));
    await enqueueDistributionJob(articleId, channel, session.userId);
    await db.insert(distributionAudit).values({
      articleId,
      action: `regenerate:${channel}`,
      actorId: session.userId,
    });
    return ok({ ok: true });
  }

  return apiError("invalid_action", "Ação desconhecida.", 400);
}

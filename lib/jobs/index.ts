/**
 * FILA DE DISTRIBUIÇÃO (seções 14-16/66-69) — enqueue + runner com retry.
 * A publicação da notícia NUNCA depende daqui: jobs são assíncronos.
 */
import { and, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import {
  articleTranslations,
  distributionAudit,
  distributionChannels,
  distributionJobs,
} from "@/lib/db/schema/distribution";
import { translateArticle } from "@/lib/services/translation";
import { generateWebStory } from "@/lib/services/webstory-generator";
import { markJobPublished, publishToChannel } from "@/lib/services/distribution";

export const DISTRIBUTION_CHANNELS = [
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

const MAX_ATTEMPTS = 5;
const BACKOFF_MINUTES = [1, 5, 30, 60, 120];

/** Enfileira (idempotente) um job para a notícia. §31: UNIQUE(article, channel). */
export async function enqueueDistributionJob(
  articleId: string,
  channel: string,
  actorId?: string | null
): Promise<{ created: boolean }> {
  const db = getDb();
  if (!db) return { created: false };

  const inserted = await db
    .insert(distributionJobs)
    .values({ articleId, channel, status: "pendente" })
    .onConflictDoNothing({ target: [distributionJobs.articleId, distributionJobs.channel] })
    .returning({ id: distributionJobs.id });

  if (inserted.length > 0) {
    await db.insert(distributionAudit).values({
      jobId: inserted[0].id,
      articleId,
      action: `enqueue:${channel}`,
      actorId: actorId ?? null,
    });
    return { created: true };
  }
  return { created: false };
}

/**
 * Ao PUBLICAR uma notícia (seção 14): cria jobs conforme
 * generateWebStory + modos globais/per-notícia. Nunca bloqueia o publish.
 */
export async function enqueueForPublishedArticle(
  articleId: string,
  actorId?: string | null
): Promise<string[]> {
  const db = getDb();
  if (!db) return [];
  const article = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
  if (!article) return [];

  const channels = await db.query.distributionChannels.findMany();
  const modeOf = (channel: string): string =>
    (article.distributionOverrides as Record<string, string> | null)?.[channel] ??
    channels.find((c) => c.channel === channel)?.mode ??
    "off";

  const desired: string[] = [];
  if (article.generateWebStory) desired.push("webstory");
  if (modeOf("translate_en") === "auto") desired.push("translate_en");
  if (modeOf("translate_es") === "auto") desired.push("translate_es");
  for (const social of ["facebook", "instagram", "whatsapp", "telegram", "linkedin", "x", "conexao_id", "conexao_post"] as const) {
    if (modeOf(social) === "auto") desired.push(social);
  }

  const created: string[] = [];
  for (const channel of desired) {
    const result = await enqueueDistributionJob(articleId, channel, actorId);
    if (result.created) created.push(channel);
  }
  return created;
}

/** Runner: processa jobs pendentes com backoff e dead-letter (§68/69). */
export async function runPendingJobs(limit = 20): Promise<{ processed: number }> {
  const db = getDb();
  if (!db) return { processed: 0 };

  const now = new Date();
  const due = await db.query.distributionJobs.findMany({
    where: and(
      inArray(distributionJobs.status, ["pendente", "erro"]),
      or(isNull(distributionJobs.nextRetryAt), lte(distributionJobs.nextRetryAt, now))
    ),
    orderBy: [distributionJobs.createdAt],
    limit,
  });

  for (const job of due) {
    if (job.attempts >= MAX_ATTEMPTS) {
      // DEAD LETTER — para revisão humana, nunca tenta eternamente (§69)
      await db
        .update(distributionJobs)
        .set({ status: "erro", error: "Tentativas esgotadas (dead letter).", nextRetryAt: null, updatedAt: new Date() })
        .where(eq(distributionJobs.id, job.id));
      continue;
    }

    await db
      .update(distributionJobs)
      .set({ status: "processando", updatedAt: new Date() })
      .where(eq(distributionJobs.id, job.id));

    const article = await db.query.articles.findFirst({
      where: eq(articles.id, job.articleId),
      with: { category: true, city: true },
    });
    if (!article) {
      await db
        .update(distributionJobs)
        .set({ status: "erro", error: "Notícia não encontrada.", updatedAt: new Date() })
        .where(eq(distributionJobs.id, job.id));
      continue;
    }

    try {
      if (job.channel === "translate_en" || job.channel === "translate_es") {
        const language = job.channel === "translate_en" ? "en" : "es";
        const translation = await translateArticle(
          language,
          {
            title: article.title,
            subtitle: article.subtitle ?? null,
            summary: (article.summaryPoints as string[] | null)?.join(" · ") ?? null,
            content: article.content ?? "",
          },
          article.slug
        );
        await db
          .insert(articleTranslations)
          .values({
            articleId: article.id,
            language,
            title: translation.title,
            subtitle: translation.subtitle,
            summary: translation.summary,
            content: translation.content,
            seoTitle: translation.seo_title,
            seoDescription: translation.seo_description,
            slug: translation.slug,
            status: "publicada",
            sourceVersion: 1,
          })
          .onConflictDoUpdate({
            target: [articleTranslations.articleId, articleTranslations.language],
            set: {
              title: translation.title,
              subtitle: translation.subtitle,
              summary: translation.summary,
              content: translation.content,
              seoTitle: translation.seo_title,
              seoDescription: translation.seo_description,
              slug: translation.slug,
              status: "publicada",
              sourceVersion: 1,
              error: null,
              updatedAt: new Date(),
            },
          });
        await markJobPublished(article.id, job.channel, { ok: true });
      } else if (job.channel === "webstory") {
        const result = await generateWebStory(article.id);
        if (!result.ok) throw new Error(result.error ?? "Falha na geração da Web Story.");
        await markJobPublished(article.id, job.channel, { ok: true });
      } else {
        const result = await publishToChannel(job.channel, {
          id: article.id,
          title: article.title,
          subtitle: article.subtitle,
          summary: (article.summaryPoints as string[] | null)?.join(" · ") ?? article.subtitle ?? null,
          slug: article.slug,
          imageCard: article.imageCard,
          imageOg: article.imageOg,
          imageHero: article.imageHero,
          cityName: article.city?.name,
          categoryName: article.category?.name,
        });
        if (!result.ok && (result.status === "nao_configurado" || result.retryable === false)) {
          await db
            .update(distributionJobs)
            .set({
              status: "nao_configurado",
              error: result.error,
              nextRetryAt: null,
              updatedAt: new Date(),
            })
            .where(eq(distributionJobs.id, job.id));
          continue;
        }
        if (!result.ok) throw new Error(result.error ?? "Falha no envio.");
        await markJobPublished(article.id, job.channel, result);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro desconhecido.";
      const nextAttempt = job.attempts + 1;
      const backoffMinutes = BACKOFF_MINUTES[Math.min(nextAttempt - 1, BACKOFF_MINUTES.length - 1)] ?? 120;
      await db
        .update(distributionJobs)
        .set({
          status: "erro",
          error: message,
          attempts: nextAttempt,
          nextRetryAt: new Date(Date.now() + backoffMinutes * 60_000),
          updatedAt: new Date(),
        })
        .where(eq(distributionJobs.id, job.id));
    }
  }

  return { processed: due.length };
}

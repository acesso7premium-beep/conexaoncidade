import { and, asc, desc, eq, inArray, ne, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, articleUpdates, corrections } from "@/lib/db/schema/editorial";
import { articleTags, categories, cities, tags, topics } from "@/lib/db/schema/taxonomy";
import { toArticleLite, toAuthorSummary } from "@/lib/data/mappers";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import type { ArticleDetail, ArticleLite } from "@/lib/types/content";

/**
 * Dados da página da notícia (Fase 5).
 * Fonte única para a página pública e para /api/v1/articles/{slug}.
 */

export interface ArticleCorrection {
  id: string;
  originalText: string;
  correctedText: string;
  reason: string | null;
  createdAt: Date;
}

export interface ArticleUpdateInfo {
  id: string;
  note: string;
  createdAt: Date;
}

/** Busca a matéria completa (conteúdo sanitizado na entrada). */
export async function getArticleDetail(slug: string): Promise<ArticleDetail | null> {
  const db = getDb();
  if (!db) return null;

  const row = await db.query.articles.findFirst({
    // Apenas publicadas — rascunhos/revisão nunca vazam pela rota pública.
    where: and(eq(articles.slug, slug), articleVisibilitySql(new Date().toISOString())),
    with: { category: true, city: true, author: true, topic: true },
  });
  if (!row) return null;

  const tagRows = await db
    .select({ name: tags.name })
    .from(articleTags)
    .innerJoin(tags, eq(articleTags.tagId, tags.id))
    .where(eq(articleTags.articleId, row.id));

  return {
    ...toArticleLite(row),
    content: row.content,
    summaryPoints: row.summaryPoints,
    serviceInfo: row.serviceInfo,
    latitude: row.latitude,
    longitude: row.longitude,
    fonte: row.fonte,
    originalUrl: row.originalUrl,
    author: toAuthorSummary(row.author),
    topic: row.topic ? { slug: row.topic.slug, name: row.topic.name } : null,
    tags: tagRows.map((t) => t.name),
    viewsCount: row.viewsCount,
    seoMetaTitle: row.seoMetaTitle,
    seoMetaDescription: row.seoMetaDescription,
    originalPublishedAt: row.originalPublishedAt?.toISOString() ?? null,
    galleryImages: row.galleryImages ?? null,
  };
}

/** Correções públicas da matéria (seção 36). */
export async function getArticleCorrections(articleId: string): Promise<ArticleCorrection[]> {
  const db = getDb();
  if (!db) return [];
  return db.query.corrections.findMany({
    where: and(eq(corrections.articleId, articleId), eq(corrections.isPublic, true)),
    orderBy: [desc(corrections.createdAt)],
  });
}

/** Atualizações da matéria ("Atualizada às..."). */
export async function getArticleUpdates(articleId: string): Promise<ArticleUpdateInfo[]> {
  const db = getDb();
  if (!db) return [];
  return db.query.articleUpdates.findMany({
    where: eq(articleUpdates.articleId, articleId),
    orderBy: [desc(articleUpdates.createdAt)],
  });
}

/**
 * PONTUAÇÃO DE RELACIONAMENTO (seção 21) — função pura e testável.
 * Combina cidade, categoria, tema e tags; NUNCA apenas "as mais recentes
 * da mesma categoria".
 */
export interface RelatedSource {
  citySlug: string | null;
  categorySlug: string | null;
  topicSlug: string | null;
  tagNames: string[];
}

export interface RelatedCandidate {
  citySlug: string | null;
  categorySlug: string | null;
  topicSlug: string | null;
  tagNames: string[];
}

export function scoreRelated(source: RelatedSource, candidate: RelatedCandidate): number {
  let score = 0;
  if (source.citySlug && source.citySlug === candidate.citySlug) score += 4;
  if (source.categorySlug && source.categorySlug === candidate.categorySlug) score += 3;
  if (source.topicSlug && source.topicSlug === candidate.topicSlug) score += 2;
  const commonTags = source.tagNames.filter((tag) => candidate.tagNames.includes(tag)).length;
  score += Math.min(3, commonTags);
  return score;
}

/** Matérias relacionadas — cidade, categoria, tags, tema (seção 21). */
/**
 * MAIS NOTÍCIAS (seção 37) — recentes publicadas, excluindo a atual;
 * prioriza a mesma cidade, depois as mais novas. Limite pequeno —
 * o fim da matéria nunca vira lista infinita.
 */
export async function getRecentArticles(
  articleId: string,
  citySlug: string | null,
  limit = 8
): Promise<ArticleLite[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.query.articles.findMany({
    where: and(
      articleVisibilitySql(new Date().toISOString()),
      ne(articles.id, articleId)
    ),
    with: { category: true, city: true },
    orderBy: [desc(articles.publishedAt)],
    limit: limit * 2,
  });
  const list = rows.map((row) => toArticleLite(row));
  const sameCity = citySlug
    ? list.filter((item) => item.city?.slug === citySlug)
    : [];
  const others = list.filter((item) => item.city?.slug !== citySlug);
  return [...sameCity, ...others].slice(0, limit);
}

export async function getRelatedArticles(
  source: ArticleDetail,
  limit = 4
): Promise<ArticleLite[]> {
  const db = getDb();
  if (!db) return [];

  // Resolve ids de cidade/categoria a partir dos slugs do DTO
  const city = source.city?.slug
    ? await db.query.cities.findFirst({ where: eq(cities.slug, source.city.slug) })
    : null;
  const category = source.category?.slug
    ? await db.query.categories.findFirst({ where: eq(categories.slug, source.category.slug) })
    : null;
  if (!city && !category) return [];

  // Pool de candidatos: mesma cidade OU mesma categoria (publicadas),
  // excluindo a própria matéria.
  const pool = await db.query.articles.findMany({
    where: and(
      ne(articles.id, source.id),
      articleVisibilitySql(new Date().toISOString()),
      or(
        city ? eq(articles.cityId, city.id) : undefined,
        category ? eq(articles.categoryId, category.id) : undefined
      )
    ),
    with: { category: true, city: true },
    orderBy: [desc(articles.publishedAt)],
    limit: 20,
  });

  // Tags dos candidatos para o scoring
  const candidateTags = new Map<string, string[]>();
  if (pool.length > 0) {
    const rows = await db
      .select({ articleId: articleTags.articleId, name: tags.name })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(
        inArray(
          articleTags.articleId,
          pool.map((a) => a.id)
        )
      );
    for (const row of rows) {
      const list = candidateTags.get(row.articleId) ?? [];
      list.push(row.name);
      candidateTags.set(row.articleId, list);
    }
  }

  const scored = pool
    .map((candidate) => ({
      article: candidate,
      score: scoreRelated(
        {
          citySlug: source.city?.slug ?? null,
          categorySlug: source.category?.slug ?? null,
          topicSlug: null,
          tagNames: source.tags,
        },
        {
          citySlug: candidate.city?.slug ?? null,
          categorySlug: candidate.category?.slug ?? null,
          topicSlug: null,
          tagNames: candidateTags.get(candidate.id) ?? [],
        }
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ article }) => toArticleLite(article));
}

/** Linha do tempo do tema ("Entenda o assunto" — seção 19). */
export async function getTopicTimeline(
  topicSlug: string | null,
  currentArticleId: string,
  limit = 8
): Promise<{ slug: string; title: string; publishedAt: string }[]> {
  const db = getDb();
  if (!db || !topicSlug) return [];

  const topic = await db.query.topics.findFirst({ where: eq(topics.slug, topicSlug) });
  if (!topic) return [];

  const rows = await db.query.articles.findMany({
    where: and(
      eq(articles.topicId, topic.id),
      ne(articles.id, currentArticleId),
      articleVisibilitySql(new Date().toISOString())
    ),
    orderBy: [asc(articles.publishedAt)],
    limit,
  });

  return rows
    .filter((row) => row.publishedAt)
    .map((row) => ({
      slug: row.slug,
      title: row.title,
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    }));
}

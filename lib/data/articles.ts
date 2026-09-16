import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authors, categories, cities, topics } from "@/lib/db/schema/taxonomy";
import { toArticleLite } from "@/lib/data/mappers";
import type { ArticleLite } from "@/lib/types/content";

/**
 * Consulta de artigos — fonte única para a API pública e para a
 * camada de dados da home. Nunca inclui rascunhos: apenas matérias
 * com status publicada/atualizada.
 */

export const PUBLISHED_STATUSES = ["publicada", "atualizada"] as const;

export interface ArticleQuery {
  page?: number;
  limit?: number;
  citySlug?: string;
  categorySlug?: string;
  topicSlug?: string;
  authorSlug?: string;
  /** Busca textual simples (ILIKE) — FTS completa na Fase 7. */
  q?: string;
  /** Filtrar por destaque editorial ("manchete", "secundaria"...). */
  destaque?: string;
  /** Ordenação — linha do tempo do tema usa ascendente. */
  order?: "published_desc" | "published_asc";
}

export interface ArticleQueryResult {
  items: ArticleLite[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

/** Sem banco configurado → resultado vazio (a camada acima decide o estado). */
export async function queryArticles(params: ArticleQuery): Promise<ArticleQueryResult> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 20));

  const db = getDb();
  if (!db) {
    return { items: [], total: 0, page, limit, pages: 1 };
  }

  const conditions: SQL[] = [inArray(articles.status, PUBLISHED_STATUSES)];

  if (params.citySlug) {
    const city = await db.query.cities.findFirst({
      where: eq(cities.slug, params.citySlug),
    });
    if (!city) return { items: [], total: 0, page, limit, pages: 1 };
    conditions.push(eq(articles.cityId, city.id));
  }

  if (params.categorySlug) {
    const category = await db.query.categories.findFirst({
      where: eq(categories.slug, params.categorySlug),
    });
    if (!category) return { items: [], total: 0, page, limit, pages: 1 };
    conditions.push(eq(articles.categoryId, category.id));
  }

  if (params.topicSlug) {
    const topic = await db.query.topics.findFirst({
      where: eq(topics.slug, params.topicSlug),
    });
    if (!topic) return { items: [], total: 0, page, limit, pages: 1 };
    conditions.push(eq(articles.topicId, topic.id));
  }

  if (params.authorSlug) {
    const author = await db.query.authors.findFirst({
      where: eq(authors.slug, params.authorSlug),
    });
    if (!author) return { items: [], total: 0, page, limit, pages: 1 };
    conditions.push(eq(articles.authorId, author.id));
  }

  if (params.destaque) {
    conditions.push(eq(articles.destaque, params.destaque as "manchete" | "secundaria" | "destaque" | "none"));
  }

  if (params.q?.trim()) {
    const term = `%${params.q.trim()}%`;
    // Busca em título, chapéu, subtítulo e conteúdo (ILIKE).
    // Colunas anuláveis exigem template SQL para tipagem correta.
    conditions.push(
      sql`(${articles.title} ILIKE ${term} OR ${articles.chapeu} ILIKE ${term} OR ${articles.subtitle} ILIKE ${term} OR ${articles.content} ILIKE ${term})`
    );
  }

  const where = and(...conditions);

  const [rows, total] = await Promise.all([
    db.query.articles.findMany({
      where,
      with: { category: true, city: true, author: true },
      orderBy:
        params.order === "published_asc"
          ? [asc(articles.publishedAt), asc(articles.createdAt)]
          : [desc(articles.publishedAt), desc(articles.createdAt)],
      limit,
      offset: (page - 1) * limit,
    }),
    db.$count(articles, where),
  ]);

  return {
    items: rows.map(toArticleLite),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

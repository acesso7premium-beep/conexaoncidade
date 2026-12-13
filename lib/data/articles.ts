import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authors, categories, cities, topics } from "@/lib/db/schema/taxonomy";
import { toArticleLite } from "@/lib/data/mappers";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import type { ArticleLite } from "@/lib/types/content";

/**
 * Consulta de artigos — fonte única para a API pública e para a
 * camada de dados da home. Nunca inclui rascunhos: apenas matérias
 * com status veiculável (PRT 009: publicada/atualizada/republicada/
 * restaurada — as duas últimas respeitando a janela de exibição).
 */

export const PUBLISHED_STATUSES = ["publicada", "atualizada"] as const;

export interface ArticleQuery {
  /** GLOBAL-101: localiza títulos/excerpts/categorias/cidades (fallback PT). */
  lang?: import("@/lib/i18n/dictionaries").Lang;
  page?: number;
  limit?: number;
  citySlug?: string;
  categorySlug?: string;
  topicSlug?: string;
  authorSlug?: string;
  /** Busca textual simples (ILIKE) — FTS completa na Fase 7. */
  q?: string;
  /** Filtrar por destaque editorial ("featured", "home", "urgent"...). */
  destaque?: string;
  /** Ordenação — linha do tempo do tema usa ascendente. */
  order?: "published_desc" | "published_asc";
  /**
   * MÓDULO B: incluir publicações administrativas no resultado.
   * Padrão false — publicacao_administrativa NUNCA aparece no feed
   * público automaticamente. Painéis administrativos passam true para
   * localizar e corrigir itens bloqueados (nada é apagado).
   */
  includeAdminPublications?: boolean;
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

    // PRT 009 — visibilidade pública: publicada/atualizada sempre;
  // republicada/restaurada respeitam a janela de exibição (sem restrição temporal).
  const conditions: SQL[] = [articleVisibilitySql(new Date().toISOString())];

  // MÓDULO B — publicações administrativas ficam fora do feed público por
  // padrão. Artigos históricos (nature NULL) permanecem incluídos.
  if (!params.includeAdminPublications) {
    conditions.push(
      sql`(${articles.nature} IS DISTINCT FROM 'publicacao_administrativa')`
    );
  }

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
    conditions.push(eq(articles.destaque, params.destaque as "featured" | "home" | "urgent" | "none"));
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
      // PADRÃO §6: a cronologia segue a data ORIGINAL da fonte, nunca a
      // data de entrada no portal (cadastro posterior não altera a notícia).
      orderBy:
        params.order === "published_asc"
          ? [asc(sql`COALESCE(${articles.originalPublishedAt}, ${articles.publishedAt})`), asc(articles.createdAt)]
          : [desc(sql`COALESCE(${articles.originalPublishedAt}, ${articles.publishedAt})`), desc(articles.createdAt)],
      limit,
      offset: (page - 1) * limit,
    }),
    db.$count(articles, where),
  ]);

  // GLOBAL-101: tradução PERSISTIDA (nunca IA em runtime) com fallback PT
  let localized = rows;
  if (params.lang && params.lang !== "pt-BR") {
    const { localizeArticles } = await import("@/lib/data/translations");
    localized = await localizeArticles(rows, params.lang);
  }

  return {
    items: localized.map(toArticleLite),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

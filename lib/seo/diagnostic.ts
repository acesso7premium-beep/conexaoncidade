/**
 * PRT 023 §5 — DIAGNÓSTICO SEO DO ACERVO (números REAIS do banco).
 * Sem pontuações inventadas nem métricas oficiais do Google: apenas
 * contagens de campos pendentes nas matérias publicadas.
 */

import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { articles } from "@/lib/db/schema/editorial";
import type { LinkCandidate } from "@/lib/seo/optimizer";

export interface SeoDiagnosticCounts {
  publicadas: number;
  seoTituloPendente: number;
  seoDescricaoPendente: number;
  resumoPendente: number;
  altPendente: number;
}

/** Contagens reais de campos SEO pendentes entre as matérias publicadas. */
export async function getSeoDiagnosticCounts(
  db: Db
): Promise<SeoDiagnosticCounts | null> {
  const rows = await db.execute(sql`
    SELECT
      count(*)::int AS publicadas,
      count(*) FILTER (WHERE (seo_meta_titulo IS NULL OR length(seo_meta_titulo) = 0))::int AS seo_titulo_pendente,
      count(*) FILTER (WHERE (seo_meta_descricao IS NULL OR length(seo_meta_descricao) = 0))::int AS seo_descricao_pendente,
      count(*) FILTER (WHERE (summary_points IS NULL OR jsonb_array_length(summary_points) = 0))::int AS resumo_pendente,
      count(*) FILTER (WHERE image_hero IS NOT NULL AND length(image_hero) > 0 AND (image_alt IS NULL OR length(image_alt) = 0))::int AS alt_pendente
    FROM articles
    WHERE status = 'publicada'
  `);
  const r = rows[0] as Record<string, number> | undefined;
  if (!r) return null;
  return {
    publicadas: r.publicadas ?? 0,
    seoTituloPendente: r.seo_titulo_pendente ?? 0,
    seoDescricaoPendente: r.seo_descricao_pendente ?? 0,
    resumoPendente: r.resumo_pendente ?? 0,
    altPendente: r.alt_pendente ?? 0,
  };
}

/** Matérias publicadas recentes (exceto a própria) para sugestão de links internos. */
export async function getLinkCandidates(
  db: Db,
  excludeId: string,
  limit = 200
): Promise<LinkCandidate[]> {
  const rows = await db.query.articles.findMany({
    where: and(articleVisibilitySql(new Date().toISOString()), ne(articles.id, excludeId)),
    with: { category: true, city: true },
    orderBy: [desc(articles.publishedAt)],
    limit,
  });
  return rows.map((r) => ({
    articleId: r.id,
    slug: r.slug,
    title: r.title,
    categoryName: r.category?.name ?? null,
    cityName: r.city?.name ?? null,
  }));
}

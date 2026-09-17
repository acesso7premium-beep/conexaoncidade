import { and, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, sources } from "@/lib/db/schema/editorial";
import { normalizeTitle } from "@/lib/radar/parser";

/**
 * DETECÇÃO DE DUPLICIDADE (seção 39) — antes de importar, compara URL,
 * slug e similaridade de título com as matérias já cadastradas.
 * Nunca decide sozinha: apenas sinaliza "possível duplicidade".
 */

export interface DuplicateResult {
  articleId: string;
  articleSlug: string;
  title: string;
  score: number; // 0–100
  matchedBy: "url" | "slug" | "titulo";
}

/** Similaridade de títulos normalizados (contenção de tokens). */
export function titleSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeTitle(a).split(" ").filter(Boolean));
  const tokensB = new Set(normalizeTitle(b).split(" ").filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let common = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) common += 1;
  }
  const smaller = Math.min(tokensA.size, tokensB.size);
  return Math.round((common / smaller) * 100);
}

/** Procura a possível matéria já cadastrada para uma detecção do Radar. */
export async function findDuplicateArticle(input: {
  url: string;
  title: string;
}): Promise<DuplicateResult | null> {
  const db = getDb();
  if (!db) return null;

  // 1) Mesma URL original (fonte)
  const byUrl = await db.query.articles.findFirst({
    where: eq(articles.originalUrl, input.url),
  });
  if (byUrl) {
    return {
      articleId: byUrl.id,
      articleSlug: byUrl.slug,
      title: byUrl.title,
      score: 100,
      matchedBy: "url",
    };
  }

  // 2) Slug derivado do título da detecção
  const slug = normalizeTitle(input.title).replaceAll(" ", "-").slice(0, 120);
  if (slug) {
    const bySlug = await db.query.articles.findFirst({ where: eq(articles.slug, slug) });
    if (bySlug) {
      return {
        articleId: bySlug.id,
        articleSlug: bySlug.slug,
        title: bySlug.title,
        score: 90,
        matchedBy: "slug",
      };
    }
  }

  // 3) Similaridade semântica de título (candidatos com tokens em comum)
  const tokens = normalizeTitle(input.title).split(" ").filter(Boolean).slice(0, 6);
  if (tokens.length === 0) return null;
  const conditions: SQL[] = [];
  for (const token of tokens) {
    conditions.push(ilike(articles.title, `%${token}%`));
  }
  const candidates = await db.query.articles.findMany({
    where: or(...conditions),
    limit: 10,
  });

  let best: DuplicateResult | null = null;
  for (const candidate of candidates) {
    const score = titleSimilarity(input.title, candidate.title);
    if (score >= 70 && (!best || score > best.score)) {
      best = {
        articleId: candidate.id,
        articleSlug: candidate.slug,
        title: candidate.title,
        score,
        matchedBy: "titulo",
      };
    }
  }
  return best;
}

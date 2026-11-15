/**
 * LOCALIZAÇÃO DE CONTEÚDO (GATE GLOBAL-101) — leitura de traduções
 * PERSISTIDAS (article_translations/category_translations/
 * city_translations) com fallback POR CAMPO para o original PT.
 * NENHUMA chamada de IA em runtime — TRANSLATION_RUNTIME_API_CALLS=0.
 */
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { categoryTranslations, cityTranslations } from "@/lib/db/schema/taxonomy";
import { articleTranslations } from "@/lib/db/schema/distribution";
import type { Lang } from "@/lib/i18n/dictionaries";

const TRANSLATABLE_FIELDS = ["title", "subtitle", "summary", "content"] as const;

/** Aplica traduções persistidas com fallback campo a campo (PT fonte). */
export function applyArticleTranslations<T extends Record<string, unknown>>(
  rows: T[],
  translations: Record<string, Partial<Record<(typeof TRANSLATABLE_FIELDS)[number], string>>>
): T[] {
  if (Object.keys(translations).length === 0) return rows;
  return rows.map((row) => {
    const id = String((row as unknown as { id: string }).id ?? "");
    const tr = translations[id];
    if (!tr) return row;
    const out = { ...row };
    for (const field of TRANSLATABLE_FIELDS) {
      const value = tr[field];
      if (value && value.trim() !== "") (out as unknown as Record<string, unknown>)[field] = value;
    }
    return out;
  });
}

/** Busca EM LOTE as traduções publicadas para os artigos (1 query). */
export async function fetchArticleTranslations(
  articleIds: string[],
  lang: Lang
): Promise<Record<string, Partial<Record<(typeof TRANSLATABLE_FIELDS)[number], string>>>> {
  const db = getDb();
  if (!db || lang === "pt-BR" || articleIds.length === 0) return {};
  const rows = await db
    .select({
      articleId: articleTranslations.articleId,
      title: articleTranslations.title,
      subtitle: articleTranslations.subtitle,
      summary: articleTranslations.summary,
      content: articleTranslations.content,
    })
    .from(articleTranslations)
    .where(
      and(
        eq(articleTranslations.language, lang),
        eq(articleTranslations.status, "publicada"),
        inArray(articleTranslations.articleId, articleIds)
      )
    );
  const map: Record<string, Record<string, string>> = {};
  for (const row of rows) {
    const entry: Record<string, string> = {};
    if (row.title) entry.title = row.title;
    if (row.subtitle) entry.subtitle = row.subtitle;
    if (row.summary) entry.summary = row.summary;
    if (row.content) entry.content = row.content;
    map[row.articleId] = entry;
  }
  return map;
}

/** Nomes localizados de categorias (fallback PT por campo). */
export async function fetchCategoryLabels(
  categoryIds: string[],
  lang: Lang
): Promise<Record<string, string>> {
  const db = getDb();
  if (!db || lang === "pt-BR" || categoryIds.length === 0) return {};
  const rows = await db
    .select({ categoryId: categoryTranslations.categoryId, label: categoryTranslations.label })
    .from(categoryTranslations)
    .where(
      and(
        eq(categoryTranslations.language, lang),
        inArray(categoryTranslations.categoryId, categoryIds)
      )
    );
  return Object.fromEntries(rows.map((r) => [r.categoryId, r.label]));
}

/** Nomes localizados de cidades (fallback PT por campo). */
export async function fetchCityLabels(
  cityIds: string[],
  lang: Lang
): Promise<Record<string, string>> {
  const db = getDb();
  if (!db || lang === "pt-BR" || cityIds.length === 0) return {};
  const rows = await db
    .select({ cityId: cityTranslations.cityId, label: cityTranslations.label })
    .from(cityTranslations)
    .where(
      and(
        eq(cityTranslations.language, lang),
        inArray(cityTranslations.cityId, cityIds)
      )
    );
  return Object.fromEntries(rows.map((r) => [r.cityId, r.label]));
}

/**
 * Localiza UMA lista de artigos (com category/city aninhados) em um
 * único passo: traduções por campo + rótulos de categoria/cidade.
 * Fallback PT sempre. Sem chamadas externas.
 */
export async function localizeArticles<T extends Record<string, unknown>>(
  rows: T[],
  lang: Lang
): Promise<T[]> {
  if (lang === "pt-BR" || rows.length === 0) return rows;
  const ids = rows.map((r) => String((r as unknown as { id: string }).id ?? ""));
  const translations = await fetchArticleTranslations(ids, lang);
  const localized = applyArticleTranslations(rows, translations) as T[];

  const categoryIds = [
    ...new Set(
      rows
        .map((r) => (r as { category?: { id?: string } | null }).category?.id)
        .filter(Boolean) as string[]
    ),
  ];
  const cityIds = [
    ...new Set(
      rows
        .map((r) => (r as { city?: { id?: string } | null }).city?.id)
        .filter(Boolean) as string[]
    ),
  ];
  const catLabels = await fetchCategoryLabels(categoryIds, lang);
  const cityLabels = await fetchCityLabels(cityIds, lang);
  if (Object.keys(catLabels).length === 0 && Object.keys(cityLabels).length === 0) {
    return localized;
  }
  return localized.map((row) => {
    const out = { ...row } as unknown as Record<string, unknown>;
    const category = (row as unknown as { category?: { id?: string; name?: string } | null }).category;
    if (category && catLabels[category.id!]) {
      out.category = { ...category, name: catLabels[category.id!] };
    }
    const city = (row as unknown as { city?: { id?: string; name?: string } | null }).city;
    if (city && cityLabels[city.id!]) {
      out.city = { ...city, name: cityLabels[city.id!] };
    }
    return out as unknown as T;
  });
}

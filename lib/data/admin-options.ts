import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authors, categories, cities, topics } from "@/lib/db/schema/taxonomy";
import type { ArticleFormOption } from "@/components/admin/article-form";

/** Opções dos selects do formulário de notícia (Fase 8). */
export async function getArticleFormOptions(): Promise<{
  categories: ArticleFormOption[];
  cities: ArticleFormOption[];
  authors: ArticleFormOption[];
  topics: ArticleFormOption[];
}> {
  const db = getDb();
  if (!db) return { categories: [], cities: [], authors: [], topics: [] };

  const [categoryRows, cityRows, authorRows, topicRows] = await Promise.all([
    db.query.categories.findMany({
      where: eq(categories.isActive, true),
      orderBy: [asc(categories.position), asc(categories.name)],
    }),
    db.query.cities.findMany({ where: eq(cities.isActive, true), orderBy: [asc(cities.name)] }),
    db.query.authors.findMany({ where: eq(authors.isActive, true), orderBy: [asc(authors.name)] }),
    db.query.topics.findMany({ where: eq(topics.isActive, true), orderBy: [asc(topics.name)] }),
  ]);

  return {
    categories: categoryRows.map((row) => ({ id: row.id, label: row.name })),
    cities: cityRows.map((row) => ({ id: row.id, label: `${row.name} (${row.state})` })),
    authors: authorRows.map((row) => ({ id: row.id, label: row.name })),
    topics: topicRows.map((row) => ({ id: row.id, label: row.name })),
  };
}

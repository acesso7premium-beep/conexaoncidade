import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { categories } from "@/lib/db/schema/taxonomy";
import { menuItems } from "@/lib/config";
import type { CategoryRef } from "@/lib/types/content";

/**
 * Dados de categorias (Fase 6) — fonte: banco; fallback para o menu
 * editorial de configuração quando o banco não está disponível ou
 * a conexão falha (resiliência — seções 63/64).
 */

export interface CategorySummary extends CategoryRef {
  description: string | null;
}

function fromMenu(): CategorySummary[] {
  return menuItems
    .filter((item) => item.href.startsWith("/categoria/"))
    .map((item) => ({
      slug: item.href.replace("/categoria/", ""),
      name: item.label,
      description: null,
    }));
}

export async function getActiveCategories(): Promise<CategorySummary[]> {
  const db = getDb();
  if (!db) return fromMenu();
  try {
    const rows = await db.query.categories.findMany({
      where: eq(categories.isActive, true),
      orderBy: [asc(categories.position), asc(categories.name)],
    });
    if (rows.length === 0) return fromMenu();
    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      description: row.description,
    }));
  } catch (error) {
    console.error("[categorias] banco indisponível, usando menu:", (error as Error).message);
    return fromMenu();
  }
}

export async function getCategoryBySlugData(slug: string): Promise<CategorySummary | null> {
  const db = getDb();
  if (db) {
    try {
      const row = await db.query.categories.findFirst({
        where: eq(categories.slug, slug),
      });
      if (row) {
        return { slug: row.slug, name: row.name, description: row.description };
      }
    } catch (error) {
      console.error("[categorias] banco indisponível, usando menu:", (error as Error).message);
    }
  }
  // Fallback: menu editorial de configuração
  const menuItem = menuItems.find((item) => item.href === `/categoria/${slug}`);
  return menuItem ? { slug, name: menuItem.label, description: null } : null;
}

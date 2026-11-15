import type { ArticleLite, AuthorSummary, CityRef, CategoryRef } from "@/lib/types/content";

/**
 * Mapeadores banco → DTOs públicos.
 * Componentes NUNCA recebem linhas do banco — sempre os DTOs de
 * lib/types/content.ts (contrato API ↔ frontend).
 */

/** Linha de artigo com as relações carregadas (db.query.articles com `with`). */
export interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  chapeu: string | null;
  subtitle: string | null;
  imageCard: string | null;
  imageHero: string | null;
  imageAlt: string | null;
  imageCredit: string | null;
  publishedAt: Date | null;
  originalPublishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  category: { slug: string; name: string } | null;
  city: { slug: string; name: string; state: string | null } | null;
}

export function toCityRef(city: { slug: string; name: string; state: string | null } | null): CityRef | null {
  if (!city) return null;
  return { slug: city.slug, name: city.name, state: city.state ?? undefined };
}

export function toCategoryRef(category: { slug: string; name: string } | null): CategoryRef | null {
  if (!category) return null;
  return { slug: category.slug, name: category.name };
}

export function toAuthorSummary(
  author: { slug: string; name: string; photoUrl: string | null; bio: string | null } | null
): AuthorSummary | null {
  if (!author) return null;
  return {
    slug: author.slug,
    name: author.name,
    photoUrl: author.photoUrl,
    bio: author.bio,
  };
}

export function toArticleLite(row: ArticleRow): ArticleLite {
  const imageUrl = row.imageCard ?? row.imageHero;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    chapeu: row.chapeu,
    subtitle: row.subtitle,
    category: toCategoryRef(row.category),
    city: toCityRef(row.city),
    image: imageUrl
      ? { url: imageUrl, alt: row.imageAlt ?? "", credit: row.imageCredit }
      : null,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    originalPublishedAt: row.originalPublishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

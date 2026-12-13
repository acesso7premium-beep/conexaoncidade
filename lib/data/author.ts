import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authors } from "@/lib/db/schema/taxonomy";
import { toArticleLite } from "@/lib/data/mappers";
import type { ArticleLite, AuthorSummary } from "@/lib/types/content";

/** Dados da página do autor (seção 22). */
export interface AuthorProfile extends AuthorSummary {
  email: string | null;
  socialInstagram: string | null;
  socialFacebook: string | null;
  socialX: string | null;
  socialYoutube: string | null;
}

export async function getAuthorBySlug(slug: string): Promise<AuthorProfile | null> {
  const db = getDb();
  if (!db) return null;
  const row = await db.query.authors.findFirst({
    where: eq(authors.slug, slug),
  });
  if (!row || !row.isActive) return null;
  return {
    slug: row.slug,
    name: row.name,
    photoUrl: row.photoUrl,
    bio: row.bio,
    email: row.email,
    socialInstagram: row.socialInstagram,
    socialFacebook: row.socialFacebook,
    socialX: row.socialX,
    socialYoutube: row.socialYoutube,
  };
}

export async function getAuthorArticles(authorSlug: string, limit = 12): Promise<ArticleLite[]> {
  const db = getDb();
  if (!db) return [];
  const author = await db.query.authors.findFirst({ where: eq(authors.slug, authorSlug) });
  if (!author) return [];

  const rows = await db.query.articles.findMany({
    where: eq(articles.authorId, author.id),
    with: { category: true, city: true },
    orderBy: [desc(articles.publishedAt)],
    limit,
  });
  return rows.map(toArticleLite);
}

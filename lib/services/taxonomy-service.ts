import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authors, categories, cities } from "@/lib/db/schema/taxonomy";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { slugify } from "@/lib/services/article-service";

/**
 * SERVIÇO DE TAXONOMIA (Fase 8) — autores, categorias e cidades.
 * Escrita restrita a editor+ (canManageTaxonomy).
 */

export type TaxonomyResult<T> = { item?: T; errors?: { field: string; message: string }[] };

interface Actor {
  actorId: string;
  actorRole: string;
}

export async function createAuthor(
  actor: Actor,
  input: { name: string; slug?: string; bio?: string; email?: string }
): Promise<TaxonomyResult<{ id: string; slug: string }>> {
  if (!canManageTaxonomy(actor.actorRole)) {
    return { errors: [{ field: "_", message: "Sem permissão para gerenciar autores." }] };
  }
  const db = getDb();
  if (!db) return { errors: [{ field: "_", message: "Banco indisponível." }] };
  const name = input.name.trim();
  const slug = (input.slug?.trim() || slugify(name));
  if (!name) return { errors: [{ field: "name", message: "Nome é obrigatório." }] };
  if (!slug) return { errors: [{ field: "slug", message: "Slug inválido." }] };
  const exists = await db.query.authors.findFirst({ where: eq(authors.slug, slug) });
  if (exists) return { errors: [{ field: "slug", message: "Slug já em uso." }] };
  const row = await db
    .insert(authors)
    .values({ name, slug, bio: input.bio?.trim() || null, email: input.email?.trim() || null })
    .returning({ id: authors.id, slug: authors.slug });
  return { item: row[0] };
}

export async function createCategory(
  actor: Actor,
  input: { name: string; slug?: string; description?: string }
): Promise<TaxonomyResult<{ id: string; slug: string }>> {
  if (!canManageTaxonomy(actor.actorRole)) {
    return { errors: [{ field: "_", message: "Sem permissão para gerenciar categorias." }] };
  }
  const db = getDb();
  if (!db) return { errors: [{ field: "_", message: "Banco indisponível." }] };
  const name = input.name.trim();
  const slug = input.slug?.trim() || slugify(name);
  if (!name) return { errors: [{ field: "name", message: "Nome é obrigatório." }] };
  if (!slug) return { errors: [{ field: "slug", message: "Slug inválido." }] };
  const exists = await db.query.categories.findFirst({ where: eq(categories.slug, slug) });
  if (exists) return { errors: [{ field: "slug", message: "Slug já em uso." }] };
  const row = await db
    .insert(categories)
    .values({ name, slug, description: input.description?.trim() || null })
    .returning({ id: categories.id, slug: categories.slug });
  return { item: row[0] };
}

export async function createCity(
  actor: Actor,
  input: { name: string; slug?: string; state?: string }
): Promise<TaxonomyResult<{ id: string; slug: string }>> {
  if (!canManageTaxonomy(actor.actorRole)) {
    return { errors: [{ field: "_", message: "Sem permissão para gerenciar cidades." }] };
  }
  const db = getDb();
  if (!db) return { errors: [{ field: "_", message: "Banco indisponível." }] };
  const name = input.name.trim();
  const slug = input.slug?.trim() || slugify(name);
  if (!name) return { errors: [{ field: "name", message: "Nome é obrigatório." }] };
  if (!slug) return { errors: [{ field: "slug", message: "Slug inválido." }] };
  const exists = await db.query.cities.findFirst({ where: eq(cities.slug, slug) });
  if (exists) return { errors: [{ field: "slug", message: "Slug já em uso." }] };
  const row = await db
    .insert(cities)
    .values({ name, slug, state: input.state?.trim() || "SP" })
    .returning({ id: cities.id, slug: cities.slug });
  return { item: row[0] };
}

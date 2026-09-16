import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authors } from "@/lib/db/schema/taxonomy";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/authors — autores ativos. */
export async function GET() {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }
  const rows = await db.query.authors.findMany({
    where: eq(authors.isActive, true),
    orderBy: authors.name,
  });
  return ok({
    items: rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      photoUrl: row.photoUrl,
      bio: row.bio,
    })),
  });
}

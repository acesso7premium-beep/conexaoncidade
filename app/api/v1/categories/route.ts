import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { categories } from "@/lib/db/schema/taxonomy";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/categories — editorias ativas, ordenadas por posição. */
export async function GET() {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }
  const rows = await db.query.categories.findMany({
    where: eq(categories.isActive, true),
    orderBy: [asc(categories.position), asc(categories.name)],
  });
  return ok({
    items: rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      description: row.description,
    })),
  });
}

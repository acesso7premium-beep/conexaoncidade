import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cities } from "@/lib/db/schema/taxonomy";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/cities — cidades ativas de cobertura. */
export async function GET() {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }
  const rows = await db.query.cities.findMany({
    where: eq(cities.isActive, true),
    orderBy: cities.name,
  });
  return ok({
    items: rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      state: row.state ?? undefined,
      latitude: row.latitude,
      longitude: row.longitude,
    })),
  });
}

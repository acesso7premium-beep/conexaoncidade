import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { services } from "@/lib/db/schema/editorial";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/services — serviços cadastráveis pelo CMS (seção 9). */
export async function GET() {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }
  const rows = await db.query.services.findMany({
    where: eq(services.isActive, true),
    orderBy: [asc(services.position), asc(services.name)],
  });
  return ok({
    items: rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      description: row.description,
      icon: row.icon,
      url: row.url,
    })),
  });
}

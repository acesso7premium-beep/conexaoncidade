import { and, asc, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { events } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { apiError, ok } from "@/lib/api/response";

/**
 * GET /api/v1/events — Agenda da semana (seção 28).
 * Filtros: ?data=YYYY-MM-DD &cidade= &categoria= &a_partir_de=YYYY-MM-DD
 */
export async function GET(request: Request) {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }

  const { searchParams } = new URL(request.url);
  const conditions = [eq(events.isActive, true)];

  if (searchParams.get("data")) {
    conditions.push(eq(events.date, searchParams.get("data")!));
  }
  if (searchParams.get("a_partir_de")) {
    conditions.push(gte(events.date, searchParams.get("a_partir_de")!));
  }
  if (searchParams.get("cidade")) {
    const city = await db.query.cities.findFirst({
      where: eq(cities.slug, searchParams.get("cidade")!),
    });
    if (!city) return ok({ items: [] });
    conditions.push(eq(events.cityId, city.id));
  }

  const rows = await db.query.events.findMany({
    where: and(...conditions),
    with: { city: true, category: true },
    orderBy: [asc(events.date), asc(events.timeStart)],
    limit: 100,
  });

  return ok({
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      date: row.date,
      timeStart: row.timeStart,
      timeEnd: row.timeEnd,
      city: row.city ? { slug: row.city.slug, name: row.city.name } : null,
      local: row.local,
      address: row.address,
      category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
      imageUrl: row.imageUrl,
      price: row.price,
      url: row.url,
      organizer: row.organizer,
    })),
  });
}

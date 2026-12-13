import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { jobs } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/jobs — empregos estruturados (seção 29). ?cidade= */
export async function GET(request: Request) {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }

  const { searchParams } = new URL(request.url);
  const conditions = [eq(jobs.isActive, true)];

  if (searchParams.get("cidade")) {
    const city = await db.query.cities.findFirst({
      where: eq(cities.slug, searchParams.get("cidade")!),
    });
    if (!city) return ok({ items: [] });
    conditions.push(eq(jobs.cityId, city.id));
  }

  const rows = await db.query.jobs.findMany({
    where: and(...conditions),
    with: { city: true },
    orderBy: [asc(jobs.deadline)],
    limit: 100,
  });

  return ok({
    items: rows.map((row) => ({
      id: row.id,
      empresa: row.empresa,
      cargo: row.cargo,
      city: row.city ? { slug: row.city.slug, name: row.city.name } : null,
      salary: row.salary,
      type: row.type,
      modality: row.modality,
      description: row.description,
      requirements: row.requirements,
      date: row.date,
      deadline: row.deadline,
      source: row.source,
      url: row.url,
    })),
  });
}

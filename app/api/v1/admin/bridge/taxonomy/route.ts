import { NextResponse, type NextRequest } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authors, categories, cities } from "@/lib/db/schema/taxonomy";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/taxonomy — categorias, cidades e autores REAIS
 * para os selects dos formulários do Conexão ID. Somente leitura.
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const [categoryRows, cityRows, authorRows] = await Promise.all([
    db.query.categories.findMany({ orderBy: [asc(categories.name)] }),
    db.query.cities.findMany({ orderBy: [asc(cities.name)] }),
    db.query.authors.findMany({ orderBy: [asc(authors.name)] }),
  ]);

  return NextResponse.json({
    ok: true,
    categories: categoryRows.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    cities: cityRows.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    authors: authorRows.map((a) => ({ id: a.id, name: a.name, slug: a.slug })),
  });
}

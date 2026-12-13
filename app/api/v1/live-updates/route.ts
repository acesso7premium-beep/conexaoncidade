import { desc, eq } from "drizzle-orm";
import { liveUpdates } from "@/lib/db/schema/editorial";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok, requireDb } from "@/lib/api/response";

/**
 * GET /api/v1/live-updates — Conexão Agora (AO VIVO), ordem cronológica.
 * ?limit= (máx. 30)
 */
export async function GET(request: Request) {
  const rate = checkRateLimit(request, "live-updates");
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições. Tente novamente em instantes.", 429);
  }

  const { db, response } = requireDb();
  if (!db) return response;

  const { searchParams } = new URL(request.url);
  const limit = Math.min(30, Math.max(1, Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20));

  const rows = await db.query.liveUpdates.findMany({
    where: eq(liveUpdates.isActive, true),
    with: { city: true, category: true },
    orderBy: [desc(liveUpdates.time)],
    limit,
  });

  return ok({
    items: rows.map((row) => ({
      id: row.id,
      time: row.time.toISOString(),
      title: row.title,
      description: row.description,
      city: row.city
        ? { slug: row.city.slug, name: row.city.name, state: row.city.state ?? undefined }
        : null,
      local: row.local,
      category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
      url: row.url,
      imageUrl: row.imageUrl,
      priority: row.priority,
    })),
  });
}

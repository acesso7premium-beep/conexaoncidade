import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { apiError, ok } from "@/lib/api/response";

/**
 * GET /api/v1/health — status do portal (seção 65).
 * Verifica banco; storage/busca/radar entram nas fases correspondentes.
 */
export async function GET() {
  const db = getDb();
  if (!db) {
    return ok(
      {
        status: "degraded",
        services: { site: "ok", api: "ok", banco: "unconfigured" },
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  }

  try {
    await db.execute(sql`SELECT 1`);
    return ok({
      status: "ok",
      services: { site: "ok", api: "ok", banco: "ok" },
      timestamp: new Date().toISOString(),
    });
  } catch {
    return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  }
}

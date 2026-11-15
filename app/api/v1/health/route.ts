import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { distributionJobs } from "@/lib/db/schema/distribution";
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
    // Contadores da fila de distribuição (§33) — sem dados sensíveis
    const [pending, processing, failed] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(distributionJobs).where(sql`${distributionJobs.status} = 'pendente'`),
      db.select({ n: sql<number>`count(*)::int` }).from(distributionJobs).where(sql`${distributionJobs.status} = 'processando'`),
      db.select({ n: sql<number>`count(*)::int` }).from(distributionJobs).where(sql`${distributionJobs.status} IN ('erro', 'nao_configurado')`),
    ]);
    return ok({
      status: "ok",
      services: { site: "ok", api: "ok", banco: "ok" },
      queue: {
        jobs_pending: Number(pending[0]?.n ?? 0),
        jobs_processing: Number(processing[0]?.n ?? 0),
        jobs_failed: Number(failed[0]?.n ?? 0),
      },
      timestamp: new Date().toISOString(),
    });
  } catch {
    return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  }
}

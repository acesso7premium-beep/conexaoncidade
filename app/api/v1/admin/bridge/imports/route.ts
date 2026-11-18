import { NextResponse, type NextRequest } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { importItems, importJobs } from "@/lib/db/schema/editorial";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/imports — JOBS e itens de importação REAIS.
 * Somente leitura: origem, estado, processado/pendente/erros, histórico e
 * IDs. NENHUM job histórico é reiniciado; NENHUM processamento em massa
 * (as 598 notícias da PRT 023 permanecem intactas — regra da missão).
 * ?job_id= lista os itens de um job específico.
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const jobId = searchParams.get("job_id") ?? null;

  if (jobId) {
    const job = await db.query.importJobs.findFirst({ where: eq(importJobs.id, jobId) });
    if (!job) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    const items = await db.query.importItems.findMany({
      where: eq(importItems.jobId, jobId),
      orderBy: [asc(importItems.position)],
      limit: 200,
    });
    return NextResponse.json({
      ok: true,
      job: {
        id: job.id,
        kind: job.kind,
        status: job.status,
        total: job.total,
        processed: job.processed,
        failed: job.failed,
        createdAt: new Date(job.createdAt).toISOString(),
      },
      items: items.map((i) => ({
        id: i.id,
        position: i.position,
        input: i.input,
        status: i.status,
        queueItemId: i.queueItemId ?? null,
        error: i.error ?? null,
        retries: i.retries,
        createdAt: new Date(i.createdAt).toISOString(),
      })),
    });
  }

  const jobs = await db.query.importJobs.findMany({
    orderBy: [desc(importJobs.createdAt)],
    limit: 50,
  });

  return NextResponse.json({
    ok: true,
    items: jobs.map((j) => ({
      id: j.id,
      kind: j.kind,
      status: j.status,
      total: j.total,
      processed: j.processed,
      failed: j.failed,
      pending: Math.max(0, j.total - j.processed - j.failed),
      createdAt: new Date(j.createdAt).toISOString(),
    })),
  });
}

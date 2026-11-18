import { NextResponse, type NextRequest } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { count, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  articles,
  editorialQueue,
  importJobs,
  importItems,
  sources,
  auditLogs,
} from "@/lib/db/schema/editorial";
import { adCampaigns } from "@/lib/db/schema/business";
import { distributionJobs } from "@/lib/db/schema/distribution";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/overview — VISÃO GERAL ADMINISTRATIVA
 * (PRT 024 FASE C — Administração Unificada no Conexão ID).
 *
 * - Autenticação: X-Service-Key serviço-a-serviço (mesmo segredo do
 *   sync/articles — identidade de serviço do Conexão ID). Padrão
 *   safeEqual: sha256 + timingSafeEqual, segredo nunca em logs.
 * - READ-ONLY: apenas SELECTs/contagens reais via drizzle. Nenhuma escrita.
 * - Sem banco configurado (DATABASE_URL ausente) → 503 honesto; o
 *   Conexão ID exibe estado de erro (nunca dados fictícios).
 * - A autorização por papel do usuário é validada no backend do
 *   Conexão ID ANTES desta chamada (require_role); esta rota é apenas
 *   o contrato de dados entre serviços.
 */

/** Comparação em tempo constante — o segredo nunca aparece em logs. */
function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function groupCounts(rows: { status: string; count: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (row.status !== null && row.status !== undefined) out[row.status] = row.count;
  }
  return out;
}

export async function GET(request: NextRequest) {
  const key = request.headers.get("x-service-key") ?? "";
  const expected = process.env.CONEXAO_ID_SERVICE_KEY ?? "";
  if (!expected || !safeEqual(key, expected)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  try {
    const [
      articleRows,
      viewsRow,
      latest50,
      queueRows,
      recentJobs,
      failedItemsRow,
      sourcesTotal,
      sourcesActive,
      sourcesWithError,
      campaignsTotal,
      campaignRows,
      distributionPending,
      distributionError,
      recentAudit,
    ] = await Promise.all([
      db.select({ status: articles.status, count: count() }).from(articles).groupBy(articles.status),
      db
        .select({ total: sql<number>`coalesce(sum(${articles.viewsCount}), 0)` })
        .from(articles),
      db
        .select({
          id: articles.id,
          title: articles.title,
          slug: articles.slug,
          status: articles.status,
          fonte: articles.fonte,
          publishedAt: articles.publishedAt,
        })
        .from(articles)
        .where(inArray(articles.status, ["publicada", "atualizada"]))
        .orderBy(desc(articles.publishedAt))
        .limit(5),
      db
        .select({ status: editorialQueue.status, count: count() })
        .from(editorialQueue)
        .groupBy(editorialQueue.status),
      db
        .select({
          id: importJobs.id,
          kind: importJobs.kind,
          status: importJobs.status,
          total: importJobs.total,
          processed: importJobs.processed,
          failed: importJobs.failed,
          createdAt: importJobs.createdAt,
        })
        .from(importJobs)
        .orderBy(desc(importJobs.createdAt))
        .limit(5),
      db.select({ count: count() }).from(importItems).where(eq(importItems.status, "erro")),
      db.select({ total: count() }).from(sources),
      db.select({ total: count() }).from(sources).where(eq(sources.isActive, true)),
      db.select({ total: count() }).from(sources).where(isNotNull(sources.lastError)),
      db.select({ total: count() }).from(adCampaigns),
      db
        .select({ status: adCampaigns.status, count: count() })
        .from(adCampaigns)
        .groupBy(adCampaigns.status),
      db.select({ total: count() }).from(distributionJobs).where(eq(distributionJobs.status, "pendente")),
      db.select({ total: count() }).from(distributionJobs).where(eq(distributionJobs.status, "erro")),
      db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(5),
    ]);

    const byStatus = groupCounts(articleRows);
    const queueByStatus = groupCounts(queueRows);
    const campaignsByStatus = groupCounts(campaignRows);

    const latestPublished = latest50.map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      status: a.status,
      fonte: a.fonte ?? null,
      publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : null,
    }));

    const totalViews = Number(viewsRow[0]?.total ?? 0);
    const failedItems = failedItemsRow[0]?.count ?? 0;
    const sourcesWithErrorCount = sourcesWithError[0]?.total ?? 0;

    // Alertas operacionais derivados de dados REAIS (nunca fictícios).
    const alerts: { level: "info" | "warning" | "critical"; message: string; count: number }[] = [];
    const queueErro = queueByStatus["erro"] ?? 0;
    if (queueErro > 0) {
      alerts.push({ level: "critical", message: "Itens da fila editorial em erro", count: queueErro });
    }
    if (failedItems > 0) {
      alerts.push({ level: "warning", message: "Itens de importação com falha", count: failedItems });
    }
    const campaignsProblem =
      (campaignsByStatus["sem_criativo"] ?? 0) + (campaignsByStatus["erro"] ?? 0);
    if (campaignsProblem > 0) {
      alerts.push({ level: "warning", message: "Campanhas sem criativo ou em erro", count: campaignsProblem });
    }
    if (sourcesWithErrorCount > 0) {
      alerts.push({
        level: "warning",
        message: "Fontes com último erro registrado",
        count: sourcesWithErrorCount,
      });
    }
    const distributionErrors = distributionError[0]?.total ?? 0;
    if (distributionErrors > 0) {
      alerts.push({ level: "warning", message: "Distribuições com erro", count: distributionErrors });
    }

    return NextResponse.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      articles: {
        total: articleRows.reduce((acc, r) => acc + r.count, 0),
        byStatus,
        totalViews,
      },
      latestPublished,
      queue: { byStatus: queueByStatus, pendingReview: queueByStatus["aguardando_revisao"] ?? 0 },
      imports: {
        failedItems,
        recent: recentJobs.map((j) => ({
          id: j.id,
          kind: j.kind,
          status: j.status,
          total: j.total,
          processed: j.processed,
          failed: j.failed,
          createdAt: new Date(j.createdAt).toISOString(),
        })),
      },
      sources: {
        total: sourcesTotal[0]?.total ?? 0,
        active: sourcesActive[0]?.total ?? 0,
        withError: sourcesWithErrorCount,
      },
      campaigns: {
        total: campaignsTotal[0]?.total ?? 0,
        byStatus: campaignsByStatus,
      },
      distribution: {
        pending: distributionPending[0]?.total ?? 0,
        error: distributionErrors,
      },
      recentAudit: recentAudit.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        createdAt: new Date(a.createdAt).toISOString(),
      })),
      alerts,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}

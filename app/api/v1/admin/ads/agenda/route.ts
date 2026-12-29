import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { listAgendaWindow, listDueScheduleJobs } from "@/lib/comercial/janela2/agenda-routes";
import { parseScheduledIso } from "@/lib/comercial/janela2/agenda";

/**
 * PRT 020 ADENDO 012 — FASE A: AGENDA (calendário/lista).
 * GET /api/v1/admin/ads/agenda?de=ISO&ate=ISO — campanhas com janela que
 * intersecta [de, ate], fase (cortesia/contratual/histórica), status e
 * jobs de agendamento DEVIDOS (execução supervisionada pendente).
 * Datas em UTC (ISO com offset); interface converte para America/Sao_Paulo.
 */
export async function GET(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para consultar a agenda.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const url = new URL(request.url);
  const now = new Date();
  const de = url.searchParams.get("de") ? parseScheduledIso(url.searchParams.get("de")!) : null;
  const ate = url.searchParams.get("ate") ? parseScheduledIso(url.searchParams.get("ate")!) : null;
  if ((url.searchParams.get("de") && !de) || (url.searchParams.get("ate") && !ate)) {
    return apiError("invalid_param", "de/ate exigem ISO 8601 com offset (ex.: 2026-12-31T00:00:00-03:00).", 400);
  }
  const from = de ?? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const to = ate ?? new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  if (from.getTime() >= to.getTime()) {
    return apiError("invalid_param", "de deve ser anterior a ate.", 400);
  }

  const [items, jobsDevidos] = await Promise.all([
    listAgendaWindow(db, from, to),
    listDueScheduleJobs(db, now),
  ]);

  return NextResponse.json({
    geradoEm: now.toISOString(),
    fusoArmazenamento: "UTC",
    fusoInterface: "America/Sao_Paulo",
    de: from.toISOString(),
    ate: to.toISOString(),
    itens: items.map((i) => ({
      ...i,
      startsAt: i.startsAt?.toISOString() ?? null,
      endsAt: i.endsAt?.toISOString() ?? null,
      displayStartsAt: i.displayStartsAt?.toISOString() ?? null,
      displayEndsAt: i.displayEndsAt?.toISOString() ?? null,
      pausedAt: i.pausedAt?.toISOString() ?? null,
      closedAt: i.closedAt?.toISOString() ?? null,
    })),
    jobsDevidos: jobsDevidos.map((j) => ({
      id: j.id,
      kind: j.kind,
      status: j.status,
      scheduledFor: (j.payload as { scheduledFor?: string } | null)?.scheduledFor ?? null,
      campaignId: (j.payload as { campaignId?: string } | null)?.campaignId ?? null,
    })),
  });
}

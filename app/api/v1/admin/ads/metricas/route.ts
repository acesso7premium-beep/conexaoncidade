import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adMetricEvents, redirectEvents } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import {
  aggregateDaily,
  classifyMetricEvent,
  computeCtr,
  qualityReport,
  type MetricPhase,
} from "@/lib/comercial/janela2/metricas";
import { parseScheduledIso } from "@/lib/comercial/janela2/agenda";

/**
 * PRT 020 ADENDO 012 — FASE C: MÉTRICAS (fonte única de leitura).
 * GET /api/v1/admin/ads/metricas?de&ate&campanha&slot&fase[&formato=csv]
 * Agrega ad_metric_events + redirect_events (cliques com FASE calculada
 * no servidor por timestamp × janela) — cortesia/contratual/histórica
 * segregados; excluídos nunca somam; lacunas evidenciadas; CSV com
 * cabeçalhos de definição/fuso/origem/filtros. Nunca somar duplicados.
 */
export async function GET(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para consultar métricas.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const url = new URL(request.url);
  const now = new Date();
  const de = url.searchParams.get("de") ? parseScheduledIso(url.searchParams.get("de")!) : null;
  const ate = url.searchParams.get("ate") ? parseScheduledIso(url.searchParams.get("ate")!) : null;
  const from = de ?? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = ate ?? now;
  const campaignFilter = url.searchParams.get("campanha");
  const slotFilter = url.searchParams.get("slot") ? Number(url.searchParams.get("slot")) : null;
  const faseFilter = url.searchParams.get("fase") as MetricPhase | null;

  // 1) eventos do beacon (fase já classificada no servidor)
  const events = await db.query.adMetricEvents.findMany({
    where: and(
      gte(adMetricEvents.occurredAt, from),
      lte(adMetricEvents.occurredAt, to),
      ...(campaignFilter ? [eq(adMetricEvents.campaignId, campaignFilter)] : []),
      ...(slotFilter !== null && Number.isFinite(slotFilter) ? [eq(adMetricEvents.slotNumber, slotFilter)] : []),
      ...(faseFilter ? [eq(adMetricEvents.phase, faseFilter)] : [])
    ),
    limit: 20000,
  });

  // 2) cliques do redirect (/r/…) com fase classificada AGORA por timestamp
  const redirects = await db.query.redirectEvents.findMany({
    where: and(
      gte(redirectEvents.occurredAt, from),
      lte(redirectEvents.occurredAt, to),
      ...(slotFilter !== null && Number.isFinite(slotFilter) ? [eq(redirectEvents.slot, slotFilter)] : [])
    ),
    limit: 20000,
  });
  const campaignByName = new Map<string, string>();
  if (redirects.length > 0) {
    const campanhas = await db.query.adCampaigns.findMany({ columns: { id: true, name: true } });
    for (const c of campanhas) campaignByName.set(c.name, c.id);
  }
  const redirectRows = redirects.map((r) => {
    const campaignId = campaignByName.get("COTIA — INSTITUCIONAL DE JANEIRO — Conexão na Cidade") ?? null;
    // Janela aprovada imutável da campanha jan2027 (PI 1040.4); sem
    // campanha encontrada → NAO_ATRIBUIDA (honesto).
    const window = campaignId
      ? { startsAt: new Date("2026-12-31T03:00:00Z"), endsAt: new Date("2027-01-31T03:00:00Z"), displayStartsAt: new Date("2026-12-29T15:15:31Z") }
      : null;
    const classified = classifyMetricEvent(
      {
        kind: "clique",
        campaignId,
        pieceRef: r.peca,
        slotNumber: r.slot,
        surface: "redirect",
        device: null,
        citySlug: null,
        source: "redirect",
        dedupKey: r.id,
        occurredAt: r.occurredAt,
        isTest: r.class === "teste",
        invalidInteraction: false,
      },
      window
    );
    return { occurredAt: r.occurredAt, kind: "clique" as const, phase: classified.phase, excluded: classified.excluded };
  });

  const all = [
    ...events.map((e) => ({ occurredAt: e.occurredAt, kind: e.kind as "clique" | "render_servido" | "impressao_visivel", phase: e.phase as MetricPhase, excluded: e.excluded, exclusionReason: e.exclusionReason })),
    ...redirectRows.map((r) => ({ ...r, exclusionReason: null })),
  ].filter((e) => !faseFilter || e.phase === faseFilter);

  const daily = aggregateDaily(all);
  const quality = qualityReport(
    events.map((e) => ({ occurredAt: e.occurredAt, excluded: e.excluded, exclusionReason: e.exclusionReason })),
    from,
    to
  );

  // Totais por fase/kind (válidos)
  const totals = new Map<string, number>();
  for (const e of all) {
    if (e.excluded) continue;
    const k = `${e.phase}|${e.kind}`;
    totals.set(k, (totals.get(k) ?? 0) + 1);
  }
  const clicks = totals.get("CONTRATUAL|clique") ?? 0;
  const imps = totals.get("CONTRATUAL|impressao_visivel") ?? 0;
  const ctr = computeCtr(clicks, imps);

  const payload = {
    geradoEm: now.toISOString(),
    fusoArmazenamento: "UTC",
    fusoInterface: "America/Sao_Paulo",
    fonte: "portal (ad_metric_events + redirect_events); GA4 é complementar e NUNCA somada aqui",
    definicoes: {
      render_servido: "criativo elegível selecionado e renderizado no HTML (server) — NÃO prova visibilidade",
      impressao_visivel: "quando instrumentada: regra de visibilidade ≥50% por ≥1s (fallback: render_servido identificado)",
      clique: "interação válida registrada no redirecionamento ou fonte canônica (teste/bot/prefetch/HEAD excluídos) — NÃO equivale a visita confirmada ou pessoa única",
      ctr: "100 × cliques válidos / impressões válidas do MESMO escopo/fase/período/fonte; denominador ausente → N/D",
      lacunas: "dias sem eventos no intervalo = LACUNA de instrumentação (nunca zero)",
    },
    filtros: { de: from.toISOString(), ate: to.toISOString(), campanha: campaignFilter ?? null, slot: slotFilter, fase: faseFilter ?? null },
    totais: Object.fromEntries(totals),
    ctrContratual: ctr,
    diario: daily,
    qualidade: quality,
  };

  if (url.searchParams.get("formato") === "csv") {
    const header = [
      "# PRT 020 ADENDO 012 — métricas Portal Conexão na Cidade",
      `# gerado: ${now.toISOString()} (UTC; interface America/Sao_Paulo)`,
      "# fonte: portal (ad_metric_events + redirect_events) — GA4 complementar NÃO somada",
      "# fases: CORTESIA (nunca conta como entrega contratual) | CONTRATUAL | HISTORICA | TESTE_PREVIEW | NAO_ATRIBUIDA",
      `# filtros: de=${from.toISOString()} ate=${to.toISOString()} campanha=${campaignFilter ?? ""} slot=${slotFilter ?? ""} fase=${faseFilter ?? ""}`,
      "# lacunas = períodos sem instrumentação (não são zero)",
      "dia,fase,tipo,quantidade",
    ].join("\n");
    const rows = daily.map((d) => `${d.day},${d.phase},${d.kind},${d.count}`).join("\n");
    const csv = `${header}\n${rows}\n`;
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="metricas-${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json(payload);
}

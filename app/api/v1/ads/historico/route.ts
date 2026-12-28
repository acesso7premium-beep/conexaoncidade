import { NextResponse } from "next/server";
import { and, eq, gte, lt, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adCreatives, adCampaignSlots, adSlots } from "@/lib/db/schema/business";
import { adCampaignHistoryModes, adDisplayControls } from "@/lib/db/schema/comercial";
import { campaignVisibleInPeriod, resolveDisplayDecision, resolveHistoryMode } from "@/lib/ads/history-controls";

/**
 * PRT 020 ADENDO 001 — ACERVO HISTÓRICO PÚBLICO (mês/ano).
 * Retorna as campanhas do período (incluindo Anistia restauradas),
 * preservando anunciante, espaços numerados, criativos, vínculos e
 * datas REAIS — nunca inventa vínculos. O modo de cada campanha
 * (original/atual/nenhuma) e os controles de exibição históricos são
 * aplicados. Nenhum dado privado (contatos, reservas, propostas).
 */
export async function GET(request: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  const url = new URL(request.url);
  const ano = parseInt(url.searchParams.get("ano") ?? "", 10);
  const mes = parseInt(url.searchParams.get("mes") ?? "", 10);
  if (!Number.isFinite(ano) || !Number.isFinite(mes) || mes < 1 || mes > 12 || ano < 2020 || ano > 2100) {
    return NextResponse.json(
      { error: { code: "invalid_period", message: "Parâmetros ano/mês inválidos." } },
      { status: 400 }
    );
  }
  const periodStart = new Date(Date.UTC(ano, mes - 1, 1));
  const periodEnd = new Date(Date.UTC(ano, mes, 1));

  // 1) campanhas que tocaram o período (janela) — incluindo restauradas
  const candidates = await db.query.adCampaigns.findMany({
    where: and(
      gte(adCampaigns.startsAt, new Date(Date.UTC(2020, 0, 1))),
      lt(adCampaigns.startsAt, periodEnd),
      inArray(adCampaigns.status, [
        "ativa", "agendada", "pausada", "encerrada", "restaurada", "restaurada_historica",
      ] as never[])
    ),
    limit: 400,
  });
  const campaigns = candidates.filter((c) =>
    campaignVisibleInPeriod({ id: c.id, status: String(c.status), startsAt: c.startsAt, endsAt: c.endsAt }, ano, mes)
  );

  // 2) modos e controles históricos
  const campaignIds = campaigns.map((c) => c.id);
  const modes = campaignIds.length
    ? await db.query.adCampaignHistoryModes.findMany({
        where: (t, { inArray: ia }) => ia(t.campaignId, campaignIds),
      })
    : [];
  const controls = await db.query.adDisplayControls.findMany({
    where: eq(adDisplayControls.kind, "historico"),
  });

  // 3) criativos originais + vínculos de espaço (fonte única, nada inventado)
  const creatives = campaignIds.length
    ? await db.query.adCreatives.findMany({
        where: (t, { inArray: ia }) => ia(t.campaignId, campaignIds),
      })
    : [];
  const slots = campaignIds.length
    ? await db.query.adCampaignSlots.findMany({
        where: (t, { inArray: ia }) => ia(t.campaignId, campaignIds),
      })
    : [];
  const slotIds = [...new Set(slots.map((s) => s.slotId))];
  const slotRows = slotIds.length
    ? await db.query.adSlots.findMany({
        where: (t, { inArray: ia }) => ia(t.id, slotIds),
      })
    : [];
  const slotById = new Map(slotRows.map((s) => [s.id, s]));

  const now = new Date();
  const items = campaigns.map((c) => {
    const mode = resolveHistoryMode(modes.map((m) => ({ campaignId: m.campaignId, mode: m.mode })), c.id);
    const linkedSlots = slots
      .filter((s) => s.campaignId === c.id)
      .map((s) => slotById.get(s.slotId))
      .filter(Boolean)
      .map((s) => ({ number: s!.number, code: s!.code, pageType: s!.pageType }));

    // controle histórico global desliga a exibição do acervo inteiro
    const decision = resolveDisplayDecision(
      controls.map((k) => ({ scope: k.scope as never, targetKey: k.targetKey, kind: k.kind as never, enabled: k.enabled, validFrom: k.validFrom, validTo: k.validTo })),
      "historico",
      { page: `/publicidade/historico`, campaignId: c.id, slotNumber: linkedSlots[0]?.number ?? 0, device: "desktop", municipalitySlug: "", miniportalSlug: null },
      now
    );

    return {
      id: c.id,
      nome: c.name,
      anunciante: c.advertiser ?? null,
      status: String(c.status),
      vigenciaOriginal: { inicio: c.startsAt, fim: c.endsAt },
      republicadaEm: c.republishedAt,
      restaurada: ["restaurada", "restaurada_historica"].includes(String(c.status)),
      modo: mode,
      exibivel: decision.display,
      espacos: linkedSlots,
      criativos: creatives
        .filter((cr) => cr.campaignId === c.id)
        .map((cr) => ({
          nome: cr.name,
          tipo: cr.type,
          viewport: cr.viewport,
          largura: cr.width,
          altura: cr.height,
          arquivo: cr.fileUrl,
          alt: cr.alt,
          cta: cr.cta,
        })),
    };
  });

  return NextResponse.json({ ano, mes, total: items.length, campanhas: items });
}

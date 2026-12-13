/**
 * PRT 012 ADENDO 003 — inteligência comercial (AD210/AD211/AD213).
 *
 * AD210 — comparativos temporais: períodos equivalentes, sem crescimento
 *   percentual artificial quando a base anterior não existe (N/A).
 * AD211 — visão territorial TABULAR (alternativa acessível a mapa): por
 *   município real dos eventos. Sem coordenadas inventadas.
 * AD213 — inventário comercializável: distingue ocupação comercial,
 *   preenchimento por fallback institucional e disponibilidade; NUNCA gera
 *   contratos/cobranças automaticamente.
 */
import { and, eq, gte, lte } from "drizzle-orm";
import { adCampaigns, adEvents } from "@/lib/db/schema/business";
import { getDb } from "@/lib/db";
import { getAdMetrics, ctrOf, type Counter } from "@/lib/ads/metrics";

export interface PeriodComparison {
  current: Counter;
  previous: Counter;
  impressionsDelta: number | "N/A";
  clicksDelta: number | "N/A";
  ctrDelta: number | "N/A";
}

/** AD210 — compara períodos EQUIVALENTES (mesma duração). */
export async function comparePeriods(
  end: Date,
  days: number,
  filters: { slotCode?: string; city?: string; campaignId?: string } = {}
): Promise<PeriodComparison> {
  const ms = days * 24 * 3600 * 1000;
  const currentEnd = end;
  const currentStart = new Date(end.getTime() - ms);
  const previousStart = new Date(currentStart.getTime() - ms);
  const [current, previous] = await Promise.all([
    getAdMetrics({ ...filters, since: currentStart, until: currentEnd }, { comercial: true }),
    getAdMetrics({ ...filters, since: previousStart, until: currentStart }, { comercial: true }),
  ]);
  const delta = (a: number, b: number): number | "N/A" => (b === 0 ? "N/A" : Math.round(((a - b) / b) * 10000) / 100);
  return {
    current: { impressions: current.impressions, clicks: current.clicks, ctr: current.ctr },
    previous: { impressions: previous.impressions, clicks: previous.clicks, ctr: previous.ctr },
    impressionsDelta: delta(current.impressions, previous.impressions),
    clicksDelta: delta(current.clicks, previous.clicks),
    ctrDelta: current.ctr === "N/A" || previous.ctr === "N/A" ? "N/A" : Math.round((current.ctr - previous.ctr) * 100) / 100,
  };
}

export interface CityRow {
  city: string;
  impressions: number;
  clicks: number;
  ctr: number | "N/A";
}

/** AD211 — desempenho territorial TABULAR (por município real dos eventos). */
export async function territorialPerformance(
  since: Date
): Promise<{ rows: CityRow[] }> {
  const db = getDb();
  if (!db) return { rows: [] };
  const rows: CityRow[] = [];
  const q = await db
    .select({ city: adEvents.city, eventType: adEvents.eventType })
    .from(adEvents)
    .where(and(gte(adEvents.createdAt, since), lte(adEvents.createdAt, new Date())));
  const agg = new Map<string, { impressions: number; clicks: number }>();
  for (const r of q) {
    const key = r.city ?? "(sem cidade)";
    const cur = agg.get(key) ?? { impressions: 0, clicks: 0 };
    if (r.eventType === "impression") cur.impressions += 1;
    if (r.eventType === "click") cur.clicks += 1;
    agg.set(key, cur);
  }
  for (const [city, c] of [...agg.entries()].sort((a, b) => b[1].impressions - a[1].impressions)) {
    rows.push({ city, impressions: c.impressions, clicks: c.clicks, ctr: ctrOf(c.impressions, c.clicks) });
  }
  return { rows };
}

export interface CommercialSlot {
  code: string;
  /** campanhas comerciais ativas vinculadas (não institucionais) */
  comercial: number;
  /** campanhas institucionais ativas vinculadas (fallback/preenchimento) */
  institucional: number;
  disponivel: boolean;
}

/** AD213 — inventário comercializável (sem gerar contratos/cobranças). */
export async function commercializableInventory(): Promise<{ rows: CommercialSlot[] }> {
  const db = getDb();
  if (!db) return { rows: [] };
  const all = await db.query.adSlots.findMany();
  const rows: CommercialSlot[] = [];
  for (const s of all) {
    const bindings = await db.query.adCampaignSlots.findMany({
      where: (t, { eq: e }) => e(t.slotId, s.id),
    });
    let comercial = 0;
    let institucional = 0;
    for (const b of bindings) {
      const c = await db.query.adCampaigns.findFirst({ where: (t, { eq: e }) => e(t.id, b.campaignId) });
      if (!c || !c.isActive) continue;
      if (c.name.toLowerCase().startsWith("institucional")) institucional += 1;
      else comercial += 1;
    }
    rows.push({
      code: s.code,
      comercial,
      institucional,
      // Preenchimento institucional NÃO torna o espaço indisponível para comercialização.
      disponivel: s.active && comercial === 0,
    });
  }
  return { rows };
}

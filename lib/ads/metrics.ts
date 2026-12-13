/**
 * PRT 012 FASE G (F15) — MÉTRICAS PUBLICITÁRIAS REAIS.
 *
 * Agregações sobre ad_events (impressões/cliques reais), com filtros por
 * período/território/dispositivo/página/campanha/slot. CTR = cliques válidos
 * ÷ impressões válidas × 100; N/A para zero impressões (nunca 100% arbitrário).
 * Tráfego de teste NÃO é distinguível nos eventos atuais — reportado como
 * limitação explícita (exclusão futura por lista de sessionKey).
 */
import { and, count, eq, gte, lte, type SQL } from "drizzle-orm";
import { adEvents } from "@/lib/db/schema/business";
import { getDb } from "@/lib/db";

export interface MetricsFilters {
  since?: Date;
  until?: Date;
  campaignId?: string;
  slotCode?: string;
  city?: string;
  device?: string;
  page?: string;
}

export interface Counter {
  impressions: number;
  clicks: number;
  ctr: number | "N/A";
}

export interface AdMetrics extends Counter {
  period: { since: Date | null; until: Date | null };
  byDevice: Record<string, Counter>;
  byCampaign: Record<string, Counter>;
  bySlot: Record<string, Counter>;
}

export function ctrOf(impressions: number, clicks: number): number | "N/A" {
  if (impressions <= 0) return "N/A";
  return Math.round((clicks / impressions) * 10000) / 100;
}

function buildWhere(filters: MetricsFilters): SQL[] {
  const conds: SQL[] = [];
  if (filters.since) conds.push(gte(adEvents.createdAt, filters.since));
  if (filters.until) conds.push(lte(adEvents.createdAt, filters.until));
  if (filters.campaignId) conds.push(eq(adEvents.campaignId, filters.campaignId));
  if (filters.slotCode) conds.push(eq(adEvents.slotCode, filters.slotCode));
  if (filters.city) conds.push(eq(adEvents.city, filters.city));
  if (filters.device) conds.push(eq(adEvents.device, filters.device));
  if (filters.page) conds.push(eq(adEvents.page, filters.page));
  return conds;
}

async function totalByEvent(conds: SQL[], eventType: "impression" | "click"): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const rows = await db
    .select({ n: count(adEvents.id).mapWith(Number) })
    .from(adEvents)
    .where(and(eq(adEvents.eventType, eventType), ...conds));
  return rows[0]?.n ?? 0;
}

async function byGroup(
  conds: SQL[],
  eventType: "impression" | "click",
  column: "device" | "campaignId" | "slotCode"
): Promise<Record<string, number>> {
  const db = getDb();
  if (!db) return {};
  const rows = await db
    .select({ label: adEvents[column], n: count(adEvents.id).mapWith(Number) })
    .from(adEvents)
    .where(and(eq(adEvents.eventType, eventType), ...conds))
    .groupBy(adEvents[column]);
  const out: Record<string, number> = {};
  for (const row of rows) {
    const key = row.label ?? "(vazio)";
    out[key] = (out[key] ?? 0) + row.n;
  }
  return out;
}

/** Métricas agregadas — dados REAIS do banco (nada é estimado ou inventado). */
export async function getAdMetrics(filters: MetricsFilters = {}): Promise<AdMetrics> {
  const conds = buildWhere(filters);
  const [impressions, clicks, impDevice, clkDevice, impCampaign, clkCampaign, impSlot, clkSlot] =
    await Promise.all([
      totalByEvent(conds, "impression"),
      totalByEvent(conds, "click"),
      byGroup(conds, "impression", "device"),
      byGroup(conds, "click", "device"),
      byGroup(conds, "impression", "campaignId"),
      byGroup(conds, "click", "campaignId"),
      byGroup(conds, "impression", "slotCode"),
      byGroup(conds, "click", "slotCode"),
    ]);

  const merge = (imp: Record<string, number>, clk: Record<string, number>): Record<string, Counter> => {
    const keys = new Set([...Object.keys(imp), ...Object.keys(clk)]);
    const out: Record<string, Counter> = {};
    for (const k of keys) {
      const i = imp[k] ?? 0;
      const c = clk[k] ?? 0;
      out[k] = { impressions: i, clicks: c, ctr: ctrOf(i, c) };
    }
    return out;
  };

  return {
    impressions,
    clicks,
    ctr: ctrOf(impressions, clicks),
    period: { since: filters.since ?? null, until: filters.until ?? null },
    byDevice: merge(impDevice, clkDevice),
    byCampaign: merge(impCampaign, clkCampaign),
    bySlot: merge(impSlot, clkSlot),
  };
}

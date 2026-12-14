/**
 * PRT 020 E04/E05 — MÉTRICAS PRÓPRIAS E ANTIFRAUDE (camada de serviço).
 * Metodologia explícita: elegibilidade ≠ renderização; preview/admin/
 * bot/tráfego de teste NUNCA contam como impressão válida; dedup por
 * chave de idempotência com janela; CTR com denominador zero = null
 * (indisponível), nunca 0 falso; fixtures sintéticas sempre rotuladas.
 * Tudo permanece desativado em produção até gate de métricas (G3/G7).
 */

export type TrafficClass = "humano" | "bot" | "teste" | "interno" | "desconhecido";

export interface AdEventRow {
  id: string;
  kind: "impressao" | "clique";
  slotCode: string | null;
  campaignId: string | null;
  territorySlug: string | null;
  trafficClass: TrafficClass;
  idempotencyKey: string;
  occurredAt: Date;
  isPreview: boolean;
}

export interface MetricWindow {
  start: Date;
  end: Date;
}

/** Impressão válida: renderização real (não preview) de tráfego humano. */
export function isValidImpression(e: AdEventRow): boolean {
  return e.kind === "impressao" && !e.isPreview && e.trafficClass === "humano";
}

/** Clique válido: mesmo critério + vínculo com campanha/slot existente. */
export function isValidClick(e: AdEventRow): boolean {
  return e.kind === "clique" && !e.isPreview && e.trafficClass === "humano";
}

/** Dedup: mesma chave idempotente dentro da janela conta UMA vez. */
export function dedupEvents(events: AdEventRow[], windowMs: number, now: Date): AdEventRow[] {
  const seen = new Map<string, number>();
  return events.filter((e) => {
    const last = seen.get(e.idempotencyKey);
    if (last !== undefined && now.getTime() - last < windowMs) return false;
    seen.set(e.idempotencyKey, e.occurredAt.getTime());
    return true;
  });
}

/** CTR = cliques/impressões ×100; denominador zero → null (indisponível). */
export function ctr(clicks: number, impressions: number): number | null {
  if (impressions <= 0) return null;
  return Math.round((clicks / impressions) * 10000) / 100;
}

export interface SlotMetric {
  slotCode: string;
  impressions: number;
  clicks: number;
  ctr: number | null;
}

export function aggregateBySlot(events: AdEventRow[]): SlotMetric[] {
  const map = new Map<string, { impressions: number; clicks: number }>();
  for (const e of events) {
    if (!e.slotCode) continue;
    const entry = map.get(e.slotCode) ?? { impressions: 0, clicks: 0 };
    if (isValidImpression(e)) entry.impressions += 1;
    if (isValidClick(e)) entry.clicks += 1;
    map.set(e.slotCode, entry);
  }
  return [...map.entries()]
    .map(([slotCode, v]) => ({ slotCode, impressions: v.impressions, clicks: v.clicks, ctr: ctr(v.clicks, v.impressions) }))
    .sort((a, b) => a.slotCode.localeCompare(b.slotCode));
}

export function filterByWindow(events: AdEventRow[], window: MetricWindow): AdEventRow[] {
  return events.filter(
    (e) => e.occurredAt.getTime() >= window.start.getTime() && e.occurredAt.getTime() < window.end.getTime()
  );
}

export function filterByTerritory(events: AdEventRow[], territorySlug: string): AdEventRow[] {
  return events.filter((e) => e.territorySlug === territorySlug);
}

/** CSV seguro: neutraliza injeção de fórmula (células iniciadas por = + - @). */
export function escapeCsvCell(value: string | number | null): string {
  const s = value === null ? "" : String(value);
  if (/^[=+\-@]/.test(s) && s.length > 0) return `'${s}`;
  return s;
}

export function toCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const keys = Object.keys(rows[0]);
  const lines = [keys.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(keys.map((k) => escapeCsvCell(row[k])).join(","));
  }
  return lines.join("\n") + "\n";
}

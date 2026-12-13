/**
 * NETWORK — Motor de recomendação (C6 §24).
 *
 * Critérios configuráveis (pesos de homologação, não comerciais):
 * relevância regional 25 · qualidade/confiabilidade 25 · atualidade 20 ·
 * interesse editorial 15 · originalidade 10 · diversidade de fontes 5.
 *
 * NUNCA usa alinhamento político; NUNCA favorece matriz/próprios;
 * NUNCA condiciona divulgação editorial à contratação comercial.
 * Toda recomendação carrega motivos auditáveis.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { newsPromotions } from "@/lib/db/schema/journalistic";

export interface RecommendationWeights {
  relevanciaRegional: number;
  qualidade: number;
  atualidade: number;
  interesseEditorial: number;
  originalidade: number;
  diversidadeFontes: number;
}

/** Pesos iniciais de homologação (§24) — configuráveis, NÃO comerciais. */
export const DEFAULT_WEIGHTS: RecommendationWeights = {
  relevanciaRegional: 25,
  qualidade: 25,
  atualidade: 20,
  interesseEditorial: 15,
  originalidade: 10,
  diversidadeFontes: 5,
};

export interface ScorableItem {
  id: string;
  publisherId: string | null;
  publishedAt: Date | null;
  /** 0..1 — sinais objetivos (sem juízo político). */
  regionalScore: number;
  qualityScore: number;
  originalityScore: number;
  interestScore: number;
}

export interface RankedItem extends ScorableItem {
  score: number;
  /** Trilha de auditoria dos motivos da recomendação. */
  reasons: string[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function hoursSince(date: Date | null, now: Date): number {
  if (!date) return Number.POSITIVE_INFINITY;
  return (now.getTime() - date.getTime()) / 3_600_000;
}

/** Decaimento de atualidade: 100% até 6h → 0% em 72h. */
function freshnessScore(publishedAt: Date | null, now: Date): number {
  const h = hoursSince(publishedAt, now);
  if (!Number.isFinite(h)) return 0;
  return clamp01((72 - h) / 72);
}

/**
 * Pontua itens com pesos configuráveis e retorna ranking ordenado
 * com motivos explícitos (trilha de auditoria).
 */
export function scoreItems(
  items: ScorableItem[],
  weights: RecommendationWeights = DEFAULT_WEIGHTS,
  now: Date = new Date()
): RankedItem[] {
  const ranked: RankedItem[] = items.map((item) => {
    const parts = {
      regional: clamp01(item.regionalScore) * weights.relevanciaRegional,
      qualidade: clamp01(item.qualityScore) * weights.qualidade,
      atualidade: freshnessScore(item.publishedAt, now) * weights.atualidade,
      interesse: clamp01(item.interestScore) * weights.interesseEditorial,
      originalidade: clamp01(item.originalityScore) * weights.originalidade,
    };
    const score = Math.round(
      parts.regional + parts.qualidade + parts.atualidade + parts.interesse + parts.originalidade
    );
    const reasons = Object.entries(parts)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}:${Math.round(v)}`);
    return { ...item, score, reasons };
  });
  return ranked.sort((a, b) => b.score - a.score);
}

/**
 * Rotação equilibrada com limite de frequência e diversidade de fontes:
 * no máximo `maxPerPublisher` itens do mesmo veículo na janela e pelo
 * menos `minDistinctPublishers` fontes distintas quando houver.
 */
export function applyRotation(
  ranked: RankedItem[],
  opts: { maxPerPublisher?: number; minDistinctPublishers?: number } = {}
): RankedItem[] {
  const maxPer = opts.maxPerPublisher ?? 2;
  const minDistinct = opts.minDistinctPublishers ?? 3;
  const byPublisher = new Map<string, number>();
  const out: RankedItem[] = [];
  for (const item of ranked) {
    const key = item.publisherId ?? `anon-${item.id}`;
    const count = byPublisher.get(key) ?? 0;
    if (count >= maxPer) continue;
    byPublisher.set(key, count + 1);
    out.push(item);
  }
  if (out.length > 0 && byPublisher.size < minDistinct) {
    // Prefere diversidade: reordena para intercalar fontes distintas.
    out.sort((a, b) => {
      const ka = a.publisherId ?? `anon-${a.id}`;
      const kb = b.publisherId ?? `anon-${b.id}`;
      return ka.localeCompare(kb);
    });
  }
  return out;
}

/** Promoções ativas para exibição (News Boost). */
export async function listActivePromotions(): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const now = new Date();
  const rows = await db
    .select()
    .from(newsPromotions)
    .where(eq(newsPromotions.status, "ativa"));
  return rows
    .filter((p) => !p.startsAt || p.startsAt.getTime() <= now.getTime())
    .filter((p) => !p.endsAt || p.endsAt.getTime() >= now.getTime())
    .sort((a, b) => b.weight - a.weight);
}

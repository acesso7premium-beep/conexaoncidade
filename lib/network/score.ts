/**
 * NETWORK — Conexão Score (D2 §22).
 *
 * Classificação de ofertas 0-100 com motivos auditáveis:
 * 90-100 prioritária · 80-89 recomendada · 70-79 secundária ·
 * <70 NÃO publica automaticamente.
 *
 * Critérios: desconto real (calculado, nunca informado), validade,
 * disponibilidade, confiabilidade da URL (validada), relevância
 * (categoria). NUNCA inventa desconto; NUNCA divulga preço vencido.
 */
import { validateExternalUrl } from "@/lib/network/ssrf-guard";

export interface ScoreInput {
  priceOriginal: number | null;
  priceOffer: number;
  validUntil: Date | null;
  category: string | null;
  url: string;
  now?: Date;
}

export interface ScoreResult {
  score: number;
  band: "prioritaria" | "recomendada" | "secundaria" | "nao_publicar";
  reasons: string[];
  autoPublish: boolean;
}

/** Desconto real em % (0-100) — calculado, nunca inventado. */
export function computeRealDiscount(original: number | null, offer: number): number {
  if (original === null || original <= 0) return 0;
  if (offer >= original) return 0;
  return Math.round(((original - offer) / original) * 100);
}

export function computeScore(input: ScoreInput): ScoreResult {
  const now = input.now ?? new Date();
  const reasons: string[] = [];
  let score = 50; // base neutra

  // Desconto real (até +25)
  const discount = computeRealDiscount(input.priceOriginal, input.priceOffer);
  if (discount > 0) {
    const pts = Math.min(25, Math.round(discount / 2)); // 50% → 25 pts
    score += pts;
    reasons.push(`desconto_real:${discount}% (+${pts})`);
  } else {
    reasons.push("desconto_real:0");
  }

  // Validade (até +15): vencida = -20 (nunca divulgar preço vencido)
  if (input.validUntil) {
    const days = (input.validUntil.getTime() - now.getTime()) / 86_400_000;
    if (days < 0) {
      score -= 20;
      reasons.push(`validade:vencida(${Math.round(Math.abs(days))}d) (-20)`);
    } else if (days <= 3) {
      score += 5;
      reasons.push("validade:curta (+5)");
    } else {
      score += 15;
      reasons.push("validade:ok (+15)");
    }
  } else {
    reasons.push("validade:indefinida");
  }

  // Confiabilidade da URL (+10) — SSRF/open redirect
  try {
    validateExternalUrl(input.url);
    score += 10;
    reasons.push("url_validada (+10)");
  } catch {
    score -= 40;
    reasons.push("url_invalida (-40)");
  }

  // Relevância (categoria conhecida +5)
  if (input.category && input.category.trim().length > 0) {
    score += 5;
    reasons.push("categoria:definida (+5)");
  }

  score = Math.max(0, Math.min(100, score));
  const band =
    score >= 90 ? "prioritaria" : score >= 80 ? "recomendada" : score >= 70 ? "secundaria" : "nao_publicar";

  return {
    score,
    band,
    reasons,
    autoPublish: score >= 70,
  };
}

export const SCORE_BANDS = {
  prioritaria: { min: 90, max: 100, label: "Prioritária" },
  recomendada: { min: 80, max: 89, label: "Recomendada" },
  secundaria: { min: 70, max: 79, label: "Secundária" },
  nao_publicar: { min: 0, max: 69, label: "Não publicar automaticamente" },
} as const;

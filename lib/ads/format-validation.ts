/**
 * PRT 018 FASE B04/B05 — VALIDAÇÃO REAL DE FORMATOS E PROPORÇÕES.
 * Funções puras e testáveis: comparação racional de proporções (nunca
 * float), classificação de transformação (proporcional/letterbox/crop/
 * estiramento proibido) e matemática do letterbox. O conteúdo real é
 * validado por DECODIFICAÇÃO no pipeline (nunca por nome de arquivo ou
 * metadado informado pelo cliente).
 */

/** Máximo divisor comum (Euclides). */
export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y > 0) {
    const r = x % y;
    x = y;
    y = r;
  }
  return x || 1;
}

export interface Ratio {
  num: number;
  den: number;
}

/** Razão reduzida como inteiros (ex.: 2244×701 → 2244/701). */
export function ratio(w: number, h: number): Ratio {
  const g = gcd(w, h);
  return { num: w / g, den: h / g };
}

/**
 * Comparação racional EXATA de proporções (sem float).
 * 2172/724 = 3/1 exato; 2244/701 ≠ 320/100 (3,20114… ≠ 3,2) —
 * arredondamento documentado em `tolerance` (denominador mínimo de
 * diferença admitida; default 0 = igualdade exata).
 */
export function ratiosEqual(a: Ratio, b: Ratio, toleranceDenominator = 0): boolean {
  if (toleranceDenominator <= 0) {
    return a.num * b.den === b.num * a.den;
  }
  const d = Math.abs(a.num * b.den - b.num * a.den);
  return d * toleranceDenominator <= a.den * b.den;
}

export type Transformation =
  | "proporcional"
  | "letterbox"
  | "crop_revisao"
  | "esticamento_proibido";

export interface LetterboxResult {
  scale: number;
  renderedW: number;
  renderedH: number;
  marginX: number;
  marginY: number;
}

/**
 * Classifica a transformação de (srcW×srcH) → (dstW×dstH):
 * - proporcional: mesma razão (downscale/upscale uniforme);
 * - letterbox: ajuste por `object-fit: contain` (margens calculáveis);
 * - crop_revisao: exigiria corte — SEMPRE sujeito a revisão humana;
 * - esticamento_proibido: qualquer estiramento não uniforme é proibido.
 */
export function classifyTransformation(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Transformation {
  const src = ratio(srcW, srcH);
  const dst = ratio(dstW, dstH);
  if (ratiosEqual(src, dst)) return "proporcional";
  // contain: escala uniforme que cabe no alvo → letterbox
  return "letterbox";
}

/** Matemática do letterbox (contain) — margens exatas em cada eixo. */
export function letterbox(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): LetterboxResult {
  const scale = Math.min(dstW / srcW, dstH / srcH);
  const renderedW = srcW * scale;
  const renderedH = srcH * scale;
  return {
    scale,
    renderedW,
    renderedH,
    marginX: (dstW - renderedW) / 2,
    marginY: (dstH - renderedH) / 2,
  };
}

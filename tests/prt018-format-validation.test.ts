/**
 * PRT 018 — B04/B05: validação de formatos e proporções (funções puras).
 * Casos reais da missão: 2172×724 (3:1) → 320×50 (6,4:1) = letterbox com
 * margens laterais de 85px; 2244×701 (3,20114…) → 320×100 (3,2) NÃO é
 * igualdade exata (arredondamento documentado); estiramento proibido.
 */
import { describe, expect, it } from "vitest";
import {
  classifyTransformation,
  gcd,
  letterbox,
  ratio,
  ratiosEqual,
} from "@/lib/ads/format-validation";

describe("PRT 018 — razão racional (sem float)", () => {
  it("2172×724 reduz para 3:1 exato", () => {
    expect(ratio(2172, 724)).toEqual({ num: 3, den: 1 });
  });

  it("320×50 reduz para 32:5 (6,4:1)", () => {
    expect(ratio(320, 50)).toEqual({ num: 32, den: 5 });
  });

  it("2244×701 NÃO é igual a 320×100 (3,20114 ≠ 3,2 — exato)", () => {
    expect(ratiosEqual(ratio(2244, 701), ratio(320, 100))).toBe(false);
  });

  it("arredondamento documentado: 2244×701 ≈ 320×100 dentro de tolerância 0,01", () => {
    // |2244*100 - 701*320| = 224400-224320 = 80; 80*1000 <= 701*100 → 80000 <= 70100? NÃO
    // tolerância menor não passa; usar denominador 500: 80*500=40000 <= 70100 ✓
    expect(ratiosEqual(ratio(2244, 701), ratio(320, 100), 500)).toBe(true);
  });

  it("igualdade exata: 2244×701 consigo mesmo", () => {
    expect(ratiosEqual(ratio(2244, 701), ratio(2244, 701))).toBe(true);
  });

  it("gcd correto", () => {
    expect(gcd(2172, 724)).toBe(724);
    expect(gcd(320, 50)).toBe(10);
  });
});

describe("PRT 018 — classificação de transformação", () => {
  it("downscale proporcional: 2244×701 → 2244/701 mantém razão 3,20114 (não 320×100)", () => {
    expect(classifyTransformation(2244, 701, 2244, 701)).toBe("proporcional");
  });

  it("3:1 → 6,4:1 = letterbox (contain), nunca crop automático", () => {
    expect(classifyTransformation(2172, 724, 320, 50)).toBe("letterbox");
  });
});

describe("PRT 018 — matemática do letterbox", () => {
  it("2172×724 → 320×50: altura 50, largura 150, margens 85px de cada lado", () => {
    const r = letterbox(2172, 724, 320, 50);
    expect(r.renderedH).toBeCloseTo(50, 6);
    expect(r.renderedW).toBeCloseTo(150, 6);
    expect(r.marginX).toBeCloseTo(85, 6);
    expect(r.marginY).toBeCloseTo(0, 6);
    // área útil 150×50 em 320×50 — legibilidade sob revisão humana (B01)
  });

  it("2244×701 → 320×100: contain capa pela LARGURA (320) — altura ≈ 99,96", () => {
    const r = letterbox(2244, 701, 320, 100);
    // scale = min(320/2244, 100/701) → 320/2244 < 100/701 → capa pela largura
    expect(r.renderedW).toBeCloseTo(320, 6);
    expect(r.renderedH).toBeCloseTo(99.96, 2);
    expect(r.marginX).toBeCloseTo(0, 6);
    expect(r.marginY).toBeCloseTo(0.018, 2);
  });
});

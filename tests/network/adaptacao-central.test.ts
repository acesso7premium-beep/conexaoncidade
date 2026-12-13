/**
 * PRT 010 FASE K — testes do núcleo da Central de Adaptação Gráfica.
 * Positivos, negativos e fidelidade (nunca deforma, nunca corta informação).
 */
import { describe, expect, it } from "vitest";
import {
  AD_FORMATS,
  adaptationManifest,
  detectDimensions,
  planAdaptation,
  sha256Hex,
} from "@/lib/ads/adaptation";

// 1×1 PNG mínimo (header + IHDR com dimensões).
function pngHeader(w: number, h: number): Buffer {
  const b = Buffer.alloc(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

function gifHeader(w: number, h: number): Buffer {
  const b = Buffer.alloc(10);
  Buffer.from("GIF89a", "ascii").copy(b, 0);
  b.writeUInt16LE(w, 6);
  b.writeUInt16LE(h, 8);
  return b;
}

describe("Central de Adaptação — detecção de dimensões", () => {
  it("detecta PNG/GIF corretamente", () => {
    expect(detectDimensions(pngHeader(300, 100))).toEqual({ width: 300, height: 100 });
    expect(detectDimensions(gifHeader(728, 90))).toEqual({ width: 728, height: 90 });
  });

  it("rejeita buffers curtos/desconhecidos sem lançar", () => {
    expect(detectDimensions(Buffer.alloc(3))).toBeNull();
    expect(detectDimensions(Buffer.from("texto aleatório sem assinatura de imagem"))).toBeNull();
  });
});

describe("Central de Adaptação — plano (fidelidade)", () => {
  const fmt320 = AD_FORMATS.find((f) => f.key === "mobile-large")!;
  const fmt970 = AD_FORMATS.find((f) => f.key === "superbanner")!;
  const hash = sha256Hex(Buffer.from("origem-fixture"));

  it("origem menor → contain-pad sem escala (nunca deforma), offset centrado", () => {
    const plan = planAdaptation({ width: 300, height: 100 }, hash, fmt320, "#c6bdb5");
    expect(plan.fit).toBe("contain-pad");
    expect(plan.scale).toBe(1);
    expect(plan.offset).toEqual({ x: 10, y: 0 }); // (320-300)/2, (100-100)/2
    expect(plan.background).toBe("#c6bdb5");
    expect(plan.crop).toBeNull();
  });

  it("origem menor no eixo X (728→970) → respiro lateral centrado", () => {
    const plan = planAdaptation({ width: 728, height: 90 }, hash, fmt970, "#cec6bd");
    expect(plan.offset).toEqual({ x: 121, y: 0 }); // (970-728)/2
  });

  it("origem maior → escala UNIFORME (proporção preservada), nunca corte", () => {
    const plan = planAdaptation({ width: 2000, height: 1000 }, hash, fmt320);
    expect(plan.fit).toBe("contain-pad");
    expect(plan.scale).toBeCloseTo(100 / 1000, 6); // min(320/2000, 100/1000) — cabe inteira
    expect(plan.crop).toBeNull();
    // proporção preservada: w/h = 2.0 em qualquer alvo
  });

  it("proporções próximas → exact (escala uniforme)", () => {
    const plan = planAdaptation({ width: 300, height: 250 }, hash, AD_FORMATS.find((f) => f.key === "rectangle")!);
    expect(plan.fit).toBe("exact");
    expect(plan.crop).toBeNull();
  });

  it("idempotência: mesmo hash+alvo → mesma chave", () => {
    const a = planAdaptation({ width: 300, height: 100 }, hash, fmt320);
    const b = planAdaptation({ width: 300, height: 100 }, hash, fmt320);
    expect(a.idempotencyKey).toBe(b.idempotencyKey);
  });

  it("manifest contém origem, plano, saída e timestamp", () => {
    const plan = planAdaptation({ width: 300, height: 100 }, hash, fmt320, "#c6bdb5");
    const m = adaptationManifest(plan, "abc123");
    expect(m.schema).toBe("central-adaptacao-grafica/v1");
    expect(m.sourceHash).toBe(hash);
    expect(m.outputHash).toBe("abc123");
    expect(m.idempotencyKey).toBe(plan.idempotencyKey);
    expect(new Date(m.generatedAt).getTime()).toBeGreaterThan(0);
  });
});

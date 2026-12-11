/**
 * NETWORK FASE D — testes unitários: Conexão Score, gerador de marcas,
 * provisionamento (privacidade/idempotência de regras).
 */
import { describe, expect, it } from "vitest";
import { computeRealDiscount, computeScore, SCORE_BANDS } from "@/lib/network/score";
import { generateEditorialBrand, isBrandNameReserved } from "@/lib/network/brand-generator";
import { ASSET_KINDS, ASSET_LABELS, ASSET_TERMS_VERSION } from "@/lib/network/provisioning";
import { containsPersonalData } from "@/lib/network/privacy";

describe("Conexão Score (§22)", () => {
  it("faixas corretas: 90-100 prioritária, 80-89 recomendada, 70-79 secundária, <70 não publica", () => {
    expect(SCORE_BANDS.prioritaria).toEqual({ min: 90, max: 100, label: "Prioritária" });
    expect(SCORE_BANDS.recomendada.min).toBe(80);
    expect(SCORE_BANDS.secundaria.min).toBe(70);
    expect(SCORE_BANDS.nao_publicar.max).toBe(69);
  });

  it("desconto real é calculado (nunca informado)", () => {
    expect(computeRealDiscount(100, 70)).toBe(30);
    expect(computeRealDiscount(100, 100)).toBe(0);
    expect(computeRealDiscount(100, 120)).toBe(0); // "desconto" negativo = 0
    expect(computeRealDiscount(null, 50)).toBe(0); // sem original = sem desconto
    expect(computeRealDiscount(0, 50)).toBe(0);
  });

  it("oferta boa (desconto 50% + validade + URL ok) atinge faixa prioritária", () => {
    const futuro = new Date(Date.now() + 30 * 86_400_000);
    const r = computeScore({
      priceOriginal: 200,
      priceOffer: 100,
      validUntil: futuro,
      category: "eletronicos",
      url: "https://loja.example/produto/1",
    });
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.band).toBe("prioritaria");
    expect(r.autoPublish).toBe(true);
  });

  it("oferta vencida é penalizada e não publica", () => {
    const passado = new Date(Date.now() - 5 * 86_400_000);
    const r = computeScore({
      priceOriginal: 100,
      priceOffer: 50,
      validUntil: passado,
      category: null,
      url: "https://loja.example/x",
    });
    expect(r.reasons.some((x) => x.startsWith("validade:vencida"))).toBe(true);
    expect(r.autoPublish).toBe(false);
  });

  it("URL inválida derruba a pontuação (não publica)", () => {
    const r = computeScore({
      priceOriginal: 100,
      priceOffer: 50,
      validUntil: new Date(Date.now() + 86_400_000),
      category: "x",
      url: "https://127.0.0.1/internal",
    });
    expect(r.reasons).toContain("url_invalida (-40)");
    expect(r.autoPublish).toBe(false);
  });

  it("sem desconto e sem validade fica abaixo de 70", () => {
    const r = computeScore({
      priceOriginal: null,
      priceOffer: 100,
      validUntil: null,
      category: null,
      url: "https://loja.example/x",
    });
    expect(r.score).toBeLessThan(70);
  });
});

describe("Gerador de marcas editoriais (§08)", () => {
  const pessoa = { name: "Zuleica Borba", email: "zuleica@exemplo.test" };

  it("gera identidade 100% independente (nunca dados pessoais)", () => {
    for (let seed = 0; seed < 10; seed++) {
      const b = generateEditorialBrand(seed);
      const hits = containsPersonalData(
        { brandName: b.name, brandSlug: b.slug, brandSlogan: b.slogan, brandDescription: b.description },
        pessoa
      );
      expect(hits).toEqual([]);
      expect(b.slug).toMatch(/^[a-z0-9]{10}$/);
    }
  });

  it("templates vêm dos exemplos curatoriais do PRT", () => {
    const b = generateEditorialBrand(0);
    expect(b.name).toBe("Radar Regional");
    expect(b.palette.primary).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("isBrandNameReserved consulta o banco (sem banco = false, fail-open para testes)", async () => {
    expect(await isBrandNameReserved("Marca Qualquer")).toBe(false);
  });
});

describe("Provisionamento (§07)", () => {
  it("os 4 kinds são os exigidos", () => {
    expect(ASSET_KINDS).toEqual(["miniportal", "achadinhos", "vejai", "blog"]);
  });

  it("rótulos e termos versionados existem", () => {
    expect(ASSET_LABELS.miniportal).toContain("Miniportal");
    expect(ASSET_LABELS.achadinhos).toBe("Achadinhos");
    expect(ASSET_LABELS.vejai).toContain("Vejaí");
    expect(ASSET_LABELS.blog).toContain("Blog");
    expect(ASSET_TERMS_VERSION).toBe("regras-ativos-v1");
  });
});

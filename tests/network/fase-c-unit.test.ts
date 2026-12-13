/**
 * NETWORK FASE C — testes unitários: recomendação, SSRF, mídia,
 * antifraude de promoções (C6/C4 §15/§24/§37).
 */
import { describe, expect, it } from "vitest";
import {
  applyRotation,
  DEFAULT_WEIGHTS,
  scoreItems,
  type ScorableItem,
} from "@/lib/network/recommendation";
import { isBlockedHost, validateExternalUrl, SsrfBlockedError } from "@/lib/network/ssrf-guard";
import { hasValidSignature, MEDIA_LIMITS, registerMedia, MediaValidationError } from "@/lib/network/media-bank";
import {
  issueClickToken,
  verifyClickToken,
  validatePromotionTarget,
} from "@/lib/network/promotion";

describe("Recomendação (§24)", () => {
  const base: ScorableItem = {
    id: "a",
    publisherId: "p1",
    publishedAt: new Date(),
    regionalScore: 1,
    qualityScore: 1,
    originalityScore: 1,
    interestScore: 1,
  };

  it("pesos somam 100", () => {
    const sum = Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });

  it("item perfeito e fresco atinge 95 (diversidade é aplicada na rotação)", () => {
    const [top] = scoreItems([{ ...base, id: "a" }]);
    expect(top.score).toBe(95);
    expect(top.reasons.length).toBeGreaterThan(0);
  });

  it("atualidade decai com o tempo (72h → 0)", () => {
    const velho = scoreItems([
      { ...base, id: "a", publishedAt: new Date(Date.now() - 72 * 3600 * 1000) },
    ])[0];
    expect(velho.score).toBe(75); // 95 - 20 de atualidade
  });

  it("sem data de publicação perde atualidade", () => {
    const semData = scoreItems([{ ...base, id: "a", publishedAt: null }])[0];
    expect(semData.score).toBe(75);
  });

  it("motivos auditáveis presentes e ordenados", () => {
    const [top] = scoreItems([
      { ...base, id: "a", regionalScore: 0.5, qualityScore: 0.5 },
    ]);
    expect(top.reasons.length).toBeGreaterThan(0);
    top.reasons.forEach((r) => expect(r).toMatch(/^\w+:\d+$/));
  });

  it("rotação limita por veículo e favorece diversidade", () => {
    const items: ScorableItem[] = Array.from({ length: 8 }, (_, i) => ({
      ...base,
      id: `a${i}`,
      publisherId: `p${i % 2}`,
    }));
    const ranked = scoreItems(items);
    const rotated = applyRotation(ranked, { maxPerPublisher: 2 });
    const counts = new Map<string, number>();
    for (const r of rotated) {
      counts.set(r.publisherId!, (counts.get(r.publisherId!) ?? 0) + 1);
    }
    for (const [, v] of counts) expect(v).toBeLessThanOrEqual(2);
  });
});

describe("SSRF guard (§37)", () => {
  it("bloqueia loopback/privados/metadados", () => {
    expect(isBlockedHost("127.0.0.1")).toBe(true);
    expect(isBlockedHost("localhost")).toBe(true);
    expect(isBlockedHost("169.254.169.254")).toBe(true);
    expect(isBlockedHost("10.0.0.5")).toBe(true);
    expect(isBlockedHost("192.168.1.1")).toBe(true);
    expect(isBlockedHost("172.16.0.1")).toBe(true);
    expect(isBlockedHost("100.64.0.1")).toBe(true);
    expect(isBlockedHost("::1")).toBe(true);
    expect(isBlockedHost("fd00::1")).toBe(true);
    expect(isBlockedHost("example.com")).toBe(false);
  });

  it("aceita apenas http/https públicos sem credenciais", () => {
    expect(validateExternalUrl("https://jornal.example/feed.xml").hostname).toBe("jornal.example");
    expect(() => validateExternalUrl("ftp://x.example/a")).toThrow(SsrfBlockedError);
    expect(() => validateExternalUrl("https://user:pass@x.example/a")).toThrow(SsrfBlockedError);
    expect(() => validateExternalUrl("https://127.0.0.1/a")).toThrow(SsrfBlockedError);
    expect(() => validateExternalUrl("nao-url")).toThrow(SsrfBlockedError);
  });
});

describe("Banco de mídia (§15)", () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

  it("valida assinaturas reais", () => {
    expect(hasValidSignature(pngBytes, "image/png")).toBe(true);
    expect(hasValidSignature(jpegBytes, "image/jpeg")).toBe(true);
    expect(hasValidSignature(pngBytes, "image/jpeg")).toBe(false); // MIME mentiroso
    expect(hasValidSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), "application/pdf")).toBe(false);
  });

  it("rejeita tipos bloqueados e acima do limite", async () => {
    await expect(
      registerMedia({
        institutionId: "inst",
        kind: "foto",
        name: "x",
        mimeType: "text/html",
        buffer: new Uint8Array(10),
      })
    ).rejects.toThrow(MediaValidationError);
    await expect(
      registerMedia({
        institutionId: "inst",
        kind: "foto",
        name: "x",
        mimeType: "image/png",
        buffer: new Uint8Array(MEDIA_LIMITS.maxSizeBytes + 1),
      })
    ).rejects.toThrow(/limite/);
  });

  it("rejeita MIME não suportado e assinatura divergente", async () => {
    await expect(
      registerMedia({ institutionId: "i", kind: "foto", name: "x", mimeType: "application/zip", buffer: new Uint8Array(4) })
    ).rejects.toThrow(/não suportado/);
    await expect(
      registerMedia({ institutionId: "i", kind: "foto", name: "x", mimeType: "image/jpeg", buffer: pngBytes })
    ).rejects.toThrow(/assinatura/);
  });
});

describe("News Boost — antifraude (§25/§26)", () => {
  it("token de clique é verificado com tempo constante", () => {
    const token = issueClickToken("promo-1", "segredo-dev");
    expect(verifyClickToken(token, "segredo-dev")).toEqual({ promotionId: "promo-1" });
    expect(verifyClickToken(token, "segredo-errado")).toBeNull();
    expect(verifyClickToken(`${token}x`, "segredo-dev")).toBeNull();
    expect(verifyClickToken("lixo", "segredo-dev")).toBeNull();
  });

  it("destino de promoção é validado (open redirect/SSRF bloqueados)", () => {
    expect(validatePromotionTarget("https://jornal.example/noticia/1").hostname).toBe("jornal.example");
    expect(() => validatePromotionTarget("https://127.0.0.1/x")).toThrow(SsrfBlockedError);
    expect(() => validatePromotionTarget("javascript:alert(1)")).toThrow(SsrfBlockedError);
  });
});

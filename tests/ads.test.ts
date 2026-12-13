import { describe, expect, it } from "vitest";
import { matchesTargeting } from "@/lib/ads/engine";
import { createClickToken, verifyClickToken } from "@/lib/ads/tracking";
import { isLikelyBot, safeRedirectTarget } from "@/lib/ads/events";

describe("lib/ads/engine — segmentação (seção 84)", () => {
  const base = {
    citySlug: "cotia",
    categorySlug: "saude",
    device: "mobile",
    page: "city",
    // Horário construído com componentes LOCAIS (independente do fuso
    // da máquina que roda o teste — o motor compara horas locais).
    now: new Date(2026, 8, 16, 14, 0, 0),
  };

  it("campanha de Cotia/Saúde/Mobile aparece no contexto certo", () => {
    expect(
      matchesTargeting(
        { cities: ["cotia"], categories: ["saude"], devices: ["mobile"] },
        base
      )
    ).toBe(true);
  });

  it("não aparece em Osasco", () => {
    expect(
      matchesTargeting({ cities: ["cotia"] }, { ...base, citySlug: "osasco" })
    ).toBe(false);
  });

  it("não aparece em categoria incompatível", () => {
    expect(
      matchesTargeting({ categories: ["saude"] }, { ...base, categorySlug: "esportes" })
    ).toBe(false);
  });

  it("não aparece em desktop quando exclusivamente mobile", () => {
    expect(
      matchesTargeting({ devices: ["mobile"] }, { ...base, device: "desktop" })
    ).toBe(false);
  });

  it("sem segmentação = aparece em qualquer contexto", () => {
    expect(matchesTargeting(null, { ...base, citySlug: "barueri" })).toBe(true);
  });

  it("respeita janela de horário", () => {
    expect(
      matchesTargeting({ hourStart: "09:00", hourEnd: "18:00" }, base)
    ).toBe(true);
    expect(
      matchesTargeting(
        { hourStart: "09:00", hourEnd: "18:00" },
        { ...base, now: new Date(2026, 8, 16, 22, 0, 0) }
      )
    ).toBe(false);
  });
});

describe("lib/ads/tracking — tokens de clique (seção 48)", () => {
  it("token HMAC opaco: roundtrip válido e sem IDs incrementais", () => {
    const token = createClickToken("camp-1", "creative-2");
    expect(token).not.toContain("camp-1"); // nunca expor id sensível
    expect(verifyClickToken(token)).toEqual({ campaignId: "camp-1", creativeId: "creative-2" });
  });

  it("token adulterado é rejeitado", () => {
    const token = createClickToken("a", "b");
    expect(verifyClickToken(token + "x")).toBeNull();
    expect(verifyClickToken("forjado.forjado")).toBeNull();
  });
});

describe("lib/ads/events — anti-fraude e segurança (seções 47/74)", () => {
  it("identifica bots/crawlers", () => {
    expect(isLikelyBot("Googlebot/2.1")).toBe(true);
    expect(isLikelyBot("curl/8.0")).toBe(true);
    expect(isLikelyBot(null)).toBe(true);
    expect(isLikelyBot("Mozilla/5.0 (iPhone)")).toBe(false);
  });

  it("bloqueia open redirect para esquemas perigosos", () => {
    expect(safeRedirectTarget("https://exemplo.com/ok")).toBe("https://exemplo.com/ok");
    expect(safeRedirectTarget("javascript:alert(1)")).toBeNull();
    expect(safeRedirectTarget("file:///etc/passwd")).toBeNull();
    expect(safeRedirectTarget(null)).toBeNull();
  });
});

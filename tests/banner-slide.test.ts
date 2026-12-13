import { describe, expect, it } from "vitest";
import {
  filterAdPoolRows,
  matchesViewport,
  type SlotCandidateRow,
} from "@/lib/ads/engine";
import {
  slideNextIndex,
  slideShouldAutoRotate,
} from "@/lib/ads/slide-rotation";

/** Linha candidata sintética — mesma forma do join campanhas×criativos. */
function row(overrides: Partial<SlotCandidateRow> = {}): SlotCandidateRow {
  return {
    campaignId: "camp-1",
    campaignName: "Campanha de teste",
    isExclusive: false,
    isPinned: false,
    weight: 1,
    frequencyCap: null,
    targeting: null,
    urlTarget: "https://exemplo.com.br",
    whatsapp: null,
    creativeId: "criativo-1",
    creativeType: "banner",
    fileUrl: "https://exemplo.com.br/banner.png",
    htmlSafe: null,
    alt: "Banner de teste",
    cta: null,
    viewport: "all",
    width: 970,
    height: 250,
    productSlug: null,
    ...overrides,
  };
}

describe("lib/ads/engine — filterAdPoolRows (PRT 020 A2, seção 84)", () => {
  const ctx = {
    citySlug: "cotia",
    categorySlug: null,
    device: "mobile",
    page: "home",
    now: new Date(2026, 10, 16, 14, 0, 0),
  };

  it("mantém criativos viewport=all em qualquer dispositivo", () => {
    const rows = [row({ viewport: "all" })];
    expect(filterAdPoolRows(rows, ctx)).toHaveLength(1);
  });

  it("remove criativo desktop-only em dispositivo mobile", () => {
    const rows = [
      row({ viewport: "all" }),
      row({ creativeId: "criativo-desktop", viewport: "desktop" }),
    ];
    const pool = filterAdPoolRows(rows, ctx);
    expect(pool).toHaveLength(1);
    expect(pool[0].creativeId).toBe("criativo-1");
  });

  it("mantém criativo desktop-only em dispositivo desktop", () => {
    const rows = [row({ creativeId: "criativo-desktop", viewport: "desktop" })];
    expect(filterAdPoolRows(rows, { ...ctx, device: "desktop" })).toHaveLength(1);
  });

  it("segmentação de cidade remove campanha incompatível", () => {
    const rows = [
      row(),
      row({ campaignId: "camp-osasco", creativeId: "criativo-osasco", targeting: { cities: ["osasco"] } }),
    ];
    const pool = filterAdPoolRows(rows, ctx);
    expect(pool).toHaveLength(1);
    expect(pool[0].campaignId).toBe("camp-1");
  });

  it("exclusividade restringe o pool à campanha exclusiva (seção 43)", () => {
    const rows = [
      row({ campaignId: "camp-2", creativeId: "criativo-2", isExclusive: true }),
      row({ campaignId: "camp-2", creativeId: "criativo-2b" }),
      row({ campaignId: "camp-1", creativeId: "criativo-1" }),
    ];
    const pool = filterAdPoolRows(rows, ctx);
    expect(pool).toHaveLength(2);
    expect(pool.every((r) => r.campaignId === "camp-2")).toBe(true);
  });

  it("respeita o limite de slides preservando a ordem de prioridade", () => {
    const rows = Array.from({ length: 8 }, (_, i) =>
      row({ campaignId: `camp-${i}`, creativeId: `criativo-${i}` })
    );
    const pool = filterAdPoolRows(rows, ctx, { limit: 3 });
    expect(pool).toHaveLength(3);
    expect(pool.map((r) => r.creativeId)).toEqual(["criativo-0", "criativo-1", "criativo-2"]);
  });

  it("pool vazio quando nenhum criativo é compatível", () => {
    const rows = [row({ targeting: { devices: ["desktop"] } })];
    expect(filterAdPoolRows(rows, ctx)).toHaveLength(0);
  });
});

describe("lib/ads/slide-rotation (PRT 020 A2)", () => {
  it("navegação circular para frente", () => {
    expect(slideNextIndex(0, 1, 3)).toBe(1);
    expect(slideNextIndex(2, 1, 3)).toBe(0);
  });

  it("navegação circular para trás", () => {
    expect(slideNextIndex(0, -1, 3)).toBe(2);
    expect(slideNextIndex(1, -1, 3)).toBe(0);
  });

  it("com um único slide o índice permanece 0", () => {
    expect(slideNextIndex(0, 1, 1)).toBe(0);
    expect(slideNextIndex(0, -1, 1)).toBe(0);
  });

  it("auto-rotação exige: sem movimento reduzido, sem pausa e >1 slide", () => {
    expect(slideShouldAutoRotate({ reducedMotion: false, paused: false, count: 3 })).toBe(true);
    expect(slideShouldAutoRotate({ reducedMotion: true, paused: false, count: 3 })).toBe(false);
    expect(slideShouldAutoRotate({ reducedMotion: false, paused: true, count: 3 })).toBe(false);
    expect(slideShouldAutoRotate({ reducedMotion: false, paused: false, count: 1 })).toBe(false);
  });
});

describe("lib/ads/engine — matchesViewport (PRT 024 FASE H.2, posição única)", () => {
  it("viewport=all concorre em qualquer dispositivo", () => {
    expect(matchesViewport("all", "desktop")).toBe(true);
    expect(matchesViewport("all", "tablet")).toBe(true);
    expect(matchesViewport("all", "mobile")).toBe(true);
  });

  it("viewport específico só concorre no dispositivo correspondente", () => {
    expect(matchesViewport("desktop", "desktop")).toBe(true);
    expect(matchesViewport("desktop", "mobile")).toBe(false);
    expect(matchesViewport("mobile", "mobile")).toBe(true);
    expect(matchesViewport("mobile", "desktop")).toBe(false);
    expect(matchesViewport("tablet", "tablet")).toBe(true);
    expect(matchesViewport("tablet", "desktop")).toBe(false);
  });
});

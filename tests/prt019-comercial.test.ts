/**
 * PRT 019 — regras comerciais (funções puras). Cenários obrigatórios:
 * sobreposição semi-aberta (adjacentes NÃO sobrepõem), preço null = sob
 * consulta (nunca 0), versões com validade, conflito somente com
 * CONFIRMADA, máquina de estados com confirmação humana, soma exata.
 */
import { describe, expect, it } from "vitest";
import {
  canTransition,
  formatPrice,
  hasConfirmedConflict,
  periodsOverlap,
  proposalTotal,
  resolvePrice,
  type PriceVersion,
} from "@/lib/comercial/service";

const at = (iso: string) => new Date(iso);

describe("PRT 019 — períodos semi-abertos", () => {
  it("sobreposição real", () => {
    expect(periodsOverlap({ start: at("2027-01-01T00:00:00Z"), end: at("2027-02-01T00:00:00Z") }, { start: at("2027-01-15T00:00:00Z"), end: at("2027-02-15T00:00:00Z") })).toBe(true);
  });
  it("adjacentes NÃO sobrepõem (fim = início do outro)", () => {
    expect(periodsOverlap({ start: at("2027-01-01T00:00:00Z"), end: at("2027-02-01T00:00:00Z") }, { start: at("2027-02-01T00:00:00Z"), end: at("2027-03-01T00:00:00Z") })).toBe(false);
  });
  it("virada de dia/mês", () => {
    expect(periodsOverlap({ start: at("2027-01-31T12:00:00Z"), end: at("2027-02-01T12:00:00Z") }, { start: at("2027-02-01T00:00:00Z"), end: at("2027-02-02T00:00:00Z") })).toBe(true);
  });
});

describe("PRT 019 — preços (centavos, null = sob consulta)", () => {
  const base: PriceVersion[] = [
    { slotId: "s1", territorySlug: null, priceCents: 49700, validFrom: at("2026-12-01T00:00:00Z"), validTo: null },
    { slotId: "s1", territorySlug: null, priceCents: 54700, validFrom: at("2027-01-01T00:00:00Z"), validTo: null },
    { slotId: "s2", territorySlug: "cotia", priceCents: 12000, validFrom: at("2026-12-01T00:00:00Z"), validTo: at("2026-12-31T23:59:59Z") },
  ];
  it("versão mais recente vigente vence", () => {
    expect(resolvePrice(base, "s1", null, at("2027-02-01T00:00:00Z"))).toBe(54700);
  });
  it("versão expirada não vale", () => {
    expect(resolvePrice(base, "s2", "cotia", at("2027-01-01T00:00:00Z"))).toBeNull();
  });
  it("sem versão = SOB CONSULTA (null, nunca 0)", () => {
    expect(resolvePrice(base, "s3", null)).toBeNull();
  });
  it("formatação", () => {
    expect(formatPrice(null)).toBe("Sob consulta");
    expect(formatPrice(49700)).toBe("R$ 497,00");
  });
});

describe("PRT 019 — reservas (confirmação humana)", () => {
  it("transições válidas e inválidas", () => {
    expect(canTransition("SOLICITADA", "EM_ANALISE")).toBe(true);
    expect(canTransition("SOLICITADA", "CONFIRMADA")).toBe(false); // exige análise
    expect(canTransition("CONFIRMADA", "CONFIRMADA")).toBe(false);
    expect(canTransition("REJEITADA", "CONFIRMADA")).toBe(false);
  });
  it("conflito somente com CONFIRMADA sobreposta", () => {
    const existing = [
      { slotId: "s1", status: "CONFIRMADA", periodStart: at("2027-02-01T00:00:00Z"), periodEnd: at("2027-03-01T00:00:00Z") },
      { slotId: "s1", status: "SOLICITADA", periodStart: at("2027-02-01T00:00:00Z"), periodEnd: at("2027-03-01T00:00:00Z") },
    ];
    expect(hasConfirmedConflict(existing, { slotId: "s1", periodStart: at("2027-02-10T00:00:00Z"), periodEnd: at("2027-02-20T00:00:00Z") })).toBe(true);
    // adjacente não conflita
    expect(hasConfirmedConflict(existing, { slotId: "s1", periodStart: at("2027-03-01T00:00:00Z"), periodEnd: at("2027-04-01T00:00:00Z") })).toBe(false);
    expect(hasConfirmedConflict([], { slotId: "s2", periodStart: at("2027-01-01T00:00:00Z"), periodEnd: at("2027-02-01T00:00:00Z") })).toBe(false);
  });
});

describe("PRT 019 — propostas (soma exata)", () => {
  it("soma em centavos", () => {
    expect(proposalTotal([{ slotId: "s1", periodDays: 30, priceCents: 49700, quantity: 2 }])).toBe(99400);
  });
  it("qualquer item sob consulta ⇒ total null", () => {
    expect(proposalTotal([{ slotId: "s1", periodDays: 30, priceCents: 49700 }, { slotId: "s2", periodDays: 30, priceCents: null }])).toBeNull();
  });
  it("lista vazia = 0", () => {
    expect(proposalTotal([])).toBe(0);
  });
});

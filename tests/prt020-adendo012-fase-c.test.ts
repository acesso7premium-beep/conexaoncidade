import { describe, expect, it } from "vitest";
import {
  classifyMetricEvent,
  validDedupKey,
  computeCtr,
  aggregateDaily,
  qualityReport,
  invalidInteraction,
  type EventInput,
} from "@/lib/comercial/janela2/metricas";

/**
 * PRT 020 ADENDO 012 — FASE C: métricas verificáveis (regras puras).
 * A12-T20/T21/T22: fases por timestamp real, exclusões com motivo,
 * CTR com denominador compatível ou N/D, lacunas ≠ zero.
 */

const janWindow = {
  startsAt: new Date("2026-12-31T03:00:00Z"),
  endsAt: new Date("2027-01-31T03:00:00Z"),
  displayStartsAt: new Date("2026-12-29T15:15:31Z"),
};

const base: EventInput = {
  kind: "clique",
  campaignId: "c1",
  pieceRef: "peca970",
  slotNumber: 11,
  surface: "redirect",
  device: null,
  citySlug: null,
  source: "portal",
  dedupKey: "abc123",
  occurredAt: new Date("2027-01-10T12:00:00Z"),
  isTest: false,
  invalidInteraction: false,
};

describe("classifyMetricEvent — fases por timestamp REAL (A12-T20/T11)", () => {
  it("cortesia: clique antes do início contratual é CORTESIA (nunca entrega)", () => {
    const e = classifyMetricEvent({ ...base, occurredAt: new Date("2026-12-30T12:00:00Z") }, janWindow);
    expect(e.phase).toBe("CORTESIA");
    expect(e.excluded).toBe(false);
  });
  it("contratual: dentro de [31/12 00:00, 31/01 00:00) BRT", () => {
    expect(classifyMetricEvent(base, janWindow).phase).toBe("CONTRATUAL");
    expect(
      classifyMetricEvent({ ...base, occurredAt: new Date("2026-12-31T03:00:00Z") }, janWindow).phase
    ).toBe("CONTRATUAL");
  });
  it("histórica: a partir de 31/01 00:00 BRT (fim exclusivo)", () => {
    expect(
      classifyMetricEvent({ ...base, occurredAt: new Date("2027-01-31T03:00:00Z") }, janWindow).phase
    ).toBe("HISTORICA");
  });
  it("TESTE_PREVIEW: evento de teste excluído com motivo", () => {
    const e = classifyMetricEvent({ ...base, isTest: true }, janWindow);
    expect(e.phase).toBe("TESTE_PREVIEW");
    expect(e.excluded).toBe(true);
    expect(e.exclusionReason).toBe("teste_preview");
  });
  it("bot/prefetch/HEAD: NAO_ATRIBUIDA excluído com motivo", () => {
    const e = classifyMetricEvent({ ...base, invalidInteraction: true }, janWindow);
    expect(e.excluded).toBe(true);
    expect(e.exclusionReason).toBe("interacao_invalida_bot_prefetch_head");
  });
  it("fora da janela: excluído (sem campanha/fora do período)", () => {
    const e = classifyMetricEvent({ ...base, campaignId: null }, janWindow);
    expect(e.excluded).toBe(true);
    const f = classifyMetricEvent({ ...base, occurredAt: new Date("2026-12-01T00:00:00Z") }, janWindow);
    expect(f.exclusionReason).toBe("fora_da_janela:fora_de_janela");
  });
});

describe("validDedupKey — opaca, limitada, sem PII óbvia", () => {
  it("aceita hex/uuid-like", () => {
    expect(validDedupKey("a1b2c3d4e5f60718293a4b5c6d7e8f90")).toBe(true);
  });
  it("rejeita e-mail, CPF-like e telefone-like", () => {
    expect(validDedupKey("x@y.com")).toBe(false);
    expect(validDedupKey("12345678901")).toBe(false);
    expect(validDedupKey("11987654321")).toBe(false);
  });
  it("rejeita vazia, longa ou com caracteres estranhos", () => {
    expect(validDedupKey("")).toBe(false);
    expect(validDedupKey("a".repeat(97))).toBe(false);
    expect(validDedupKey("abc/def")).toBe(false);
  });
});

describe("invalidInteraction — bots/prefetch/HEAD (heurística documentada)", () => {
  it("HEAD é inválido; UA vazio é provável bot", () => {
    expect(invalidInteraction("HEAD", "Mozilla")).toBe(true);
    expect(invalidInteraction("POST", null)).toBe(true);
    expect(invalidInteraction("POST", "")).toBe(true);
  });
  it("UA de bot conhecido é inválido", () => {
    expect(invalidInteraction("POST", "Googlebot/2.1")).toBe(true);
    expect(invalidInteraction("POST", "Mozilla/5.0 (X11; Linux) Chrome-Lighthouse")).toBe(true);
  });
  it("navegador comum é válido", () => {
    expect(invalidInteraction("POST", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0")).toBe(false);
  });
});

describe("computeCtr — N/D sem denominador compatível (A12-T22)", () => {
  it("calcula com denominador", () => {
    expect(computeCtr(25, 1000)).toBe(2.5);
  });
  it("N/D com denominador zero/ausente", () => {
    expect(computeCtr(10, 0)).toBe("N/D");
    expect(computeCtr(10, null)).toBe("N/D");
    expect(computeCtr(10, undefined)).toBe("N/D");
  });
});

describe("aggregateDaily — excluídos nunca somam", () => {
  it("agrega por dia/fase/kind e ignora excluídos", () => {
    const events = [
      { occurredAt: new Date("2027-01-10T10:00:00Z"), kind: "clique" as const, phase: "CONTRATUAL" as const, excluded: false },
      { occurredAt: new Date("2027-01-10T11:00:00Z"), kind: "clique" as const, phase: "CONTRATUAL" as const, excluded: false },
      { occurredAt: new Date("2027-01-10T12:00:00Z"), kind: "clique" as const, phase: "TESTE_PREVIEW" as const, excluded: true },
      { occurredAt: new Date("2026-12-30T12:00:00Z"), kind: "clique" as const, phase: "CORTESIA" as const, excluded: false },
    ];
    const daily = aggregateDaily(events);
    expect(daily).toEqual([
      { day: "2026-12-30", phase: "CORTESIA", kind: "clique", count: 1 },
      { day: "2027-01-10", phase: "CONTRATUAL", kind: "clique", count: 2 },
    ]);
  });
});

describe("qualityReport — lacunas ≠ zero", () => {
  it("identifica dias sem eventos como lacunas", () => {
    const events = [
      { occurredAt: new Date("2027-01-10T10:00:00Z"), excluded: false, exclusionReason: null },
      { occurredAt: new Date("2027-01-12T10:00:00Z"), excluded: true, exclusionReason: "teste_preview" },
    ];
    const q = qualityReport(events, new Date("2027-01-10T00:00:00Z"), new Date("2027-01-12T23:59:59Z"));
    expect(q.validos).toBe(1);
    expect(q.excluidos).toBe(1);
    expect(q.porMotivo).toEqual({ teste_preview: 1 });
    expect(q.lacunasDias).toContain("2027-01-11");
  });
  it("sem instrumentação total é evidenciado (não zero)", () => {
    const q = qualityReport([], new Date("2027-01-01T00:00:00Z"), new Date("2027-01-03T00:00:00Z"));
    expect(q.semInstrumentacao).toBe(true);
    expect(q.lacunasDias.length).toBe(3);
  });
});

/**
 * PRT 009 — Autonomia editorial, publicitária e acervo (funções puras).
 * Cobre (FASE M): notícia retroativa, restauração de arquivada, republicação
 * com data original preservada, alteração de janela, agendamento, sem prazo,
 * operações em lote, classificação histórica derivada, fixação publicitária.
 */
import { describe, expect, it } from "vitest";
import {
  PUBLISHED_STATUSES,
  isDisplayWindowOpen,
  isHistoricallyClassified,
} from "@/lib/editorial/visibility";
import {
  BATCH_ACTIONS,
  computeBatchFields,
  computeRepublicationFields,
  computeRestorationFields,
  STATUS_BY_ACTION,
} from "@/lib/editorial/admin";
import { applyPinRestriction, type SlotCandidateRow } from "@/lib/ads/engine";

const at = (iso: string) => new Date(iso);
const NOW = at("2026-12-13T12:00:00-03:00");

function row(overrides: Partial<SlotCandidateRow> = {}): SlotCandidateRow {
  return {
    campaignId: "camp-1",
    campaignName: "Teste",
    isExclusive: false,
    isPinned: false,
    weight: 1,
    frequencyCap: null,
    targeting: null,
    urlTarget: null,
    whatsapp: null,
    creativeId: "cr-1",
    creativeType: "banner",
    fileUrl: null,
    htmlSafe: null,
    alt: null,
    cta: null,
    viewport: "all",
    width: null,
    height: null,
    productSlug: null,
    ...overrides,
  };
}

describe("visibilidade editorial (PRT 009)", () => {
  it("status veiculáveis incluem publicada/atualizada/republicada/restaurada", () => {
    expect([...PUBLISHED_STATUSES]).toEqual([
      "publicada",
      "atualizada",
      "republicada",
      "restaurada",
    ]);
  });

  it("sem janela → visível (datas não escondem conteúdo)", () => {
    expect(isDisplayWindowOpen(null, null, NOW)).toBe(true);
  });

  it("janela aberta desde agora e sem prazo → visível indefinidamente", () => {
    expect(isDisplayWindowOpen(NOW, null, at("2027-06-01T00:00:00-03:00"))).toBe(true);
  });

  it("janela futura → oculta (agendamento de republicação)", () => {
    expect(isDisplayWindowOpen(at("2026-12-20T00:00:00-03:00"), null, NOW)).toBe(false);
  });

  it("janela encerrada no passado → oculta", () => {
    expect(
      isDisplayWindowOpen(at("2026-12-01T00:00:00-03:00"), at("2026-12-10T00:00:00-03:00"), NOW)
    ).toBe(false);
  });

  it("classificação histórica é derivada da data original (≥1 ano), sem alterar a data", () => {
    expect(isHistoricallyClassified(at("2024-06-01T00:00:00Z"), NOW)).toBe(true);
    expect(isHistoricallyClassified(at("2026-11-01T00:00:00Z"), NOW)).toBe(false);
    expect(isHistoricallyClassified(null, NOW)).toBe(false);
  });
});

describe("autonomia editorial (PRT 009)", () => {
  it("republicar NÃO toca em published_at — grava republished_at e janela sem prazo", () => {
    const fields = computeRepublicationFields(NOW) as unknown as Record<string, unknown>;
    expect(fields.status).toBe("republicada");
    expect(fields.republishedAt).toEqual(NOW);
    expect(fields.displayStartsAt).toEqual(NOW);
    expect(fields.displayEndsAt).toBeNull();
    expect(fields).not.toHaveProperty("publishedAt");
  });

  it("restaurar conteúdo arquivado — status restaurada com restored_at", () => {
    const fields = computeRestorationFields(NOW);
    expect(fields.status).toBe("restaurada");
    expect(fields.restoredAt).toEqual(NOW);
    expect(fields.republishedAt).toEqual(NOW);
    expect(fields.displayEndsAt).toBeNull();
  });

  it("mapa de ações cobre republicar/restaurar/pausar/arquivar/encerrar", () => {
    expect(STATUS_BY_ACTION).toEqual({
      republicar: "republicada",
      restaurar: "restaurada",
      pausar: "pausada",
      arquivar: "arquivada",
      encerrar: "encerrada",
    });
  });

  it("lote: fixar na home e remover destaque", () => {
    expect(computeBatchFields("fixar_home", NOW)).toEqual({ destaque: "home" });
    expect(computeBatchFields("remover_destaque", NOW)).toEqual({ destaque: "none" });
  });

  it("lote: arquivar registra archived_at", () => {
    const f = computeBatchFields("arquivar", NOW);
    expect(f.status).toBe("arquivada");
    expect(f.archivedAt).toEqual(NOW);
  });

  it("lote: ações válidas conhecidas", () => {
    expect([...BATCH_ACTIONS].sort()).toEqual(
      ["republicar", "restaurar", "pausar", "arquivar", "encerrar", "fixar_home", "remover_destaque"].sort()
    );
  });
});

describe("fixação publicitária (PRT 009 B.1)", () => {
  it("sem campanha fixada → pool inalterado", () => {
    const rows = [row({ campaignId: "a" }), row({ campaignId: "b" })];
    expect(applyPinRestriction(rows)).toEqual(rows);
  });

  it("com campanha fixada → pool restrito às fixadas", () => {
    const pinned = row({ campaignId: "p", isPinned: true });
    const rows = [row({ campaignId: "a" }), pinned, row({ campaignId: "b" })];
    const result = applyPinRestriction(rows);
    expect(result).toHaveLength(1);
    expect(result[0].campaignId).toBe("p");
  });

  it("múltiplas fixadas → rotação continua entre fixadas", () => {
    const rows = [
      row({ campaignId: "a" }),
      row({ campaignId: "p1", isPinned: true }),
      row({ campaignId: "p2", isPinned: true }),
    ];
    const result = applyPinRestriction(rows);
    expect(result.map((r) => r.campaignId).sort()).toEqual(["p1", "p2"]);
  });
});

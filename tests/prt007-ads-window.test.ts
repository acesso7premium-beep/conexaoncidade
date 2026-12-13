/**
 * PRT 007 — Janela de exibição e autonomia do Super Admin (funções puras).
 * Cobre (missão item 08): campanhas retroativas (2025/2024), republicação
 * de vencidas, campanha sem prazo, agendamento, desativação/reativação,
 * preservação de datas originais e regras do motor.
 */
import { describe, expect, it } from "vitest";
import {
  AUTO_DISPLAY_STATUSES,
  isDisplayWindowOpen,
} from "@/lib/ads/engine";
import {
  STATUS_BY_ACTION,
  computeActivateFields,
  computeRestoreFields,
  computeScheduleFields,
  duplicatedCampaignName,
} from "@/lib/ads/admin";

const at = (iso: string) => new Date(iso);
const NOW = at("2026-12-12T12:00:00-03:00");

describe("isDisplayWindowOpen — janela de exibição (PRT 007)", () => {
  it("vigência original aberta, sem janela de exibição → aberta", () => {
    expect(
      isDisplayWindowOpen(
        { startsAt: at("2026-11-01T00:00:00Z"), endsAt: at("2026-12-31T00:00:00Z"), displayStartsAt: null, displayEndsAt: null },
        NOW
      )
    ).toBe(true);
  });

  it("campanha vencida (vigência original no passado) → fechada na veiculação automática", () => {
    expect(
      isDisplayWindowOpen(
        { startsAt: at("2024-01-01T00:00:00Z"), endsAt: at("2024-02-01T00:00:00Z"), displayStartsAt: null, displayEndsAt: null },
        NOW
      )
    ).toBe(false);
  });

  it("campanha retroativa 2025 com janela de exibição aberta → aberta (republicação)", () => {
    expect(
      isDisplayWindowOpen(
        {
          startsAt: at("2025-05-01T00:00:00Z"),
          endsAt: at("2025-06-01T00:00:00Z"),
          displayStartsAt: at("2026-12-12T00:00:00-03:00"),
          displayEndsAt: null,
        },
        NOW
      )
    ).toBe(true);
  });

  it("campanha retroativa 2024 com janela de exibição futura → fechada (agendamento)", () => {
    expect(
      isDisplayWindowOpen(
        {
          startsAt: at("2024-01-01T00:00:00Z"),
          endsAt: at("2024-02-01T00:00:00Z"),
          displayStartsAt: at("2026-12-20T00:00:00-03:00"),
          displayEndsAt: null,
        },
        NOW
      )
    ).toBe(false);
  });

  it("sem prazo: janela com início preenchido e fim nulo → aberta indefinidamente", () => {
    expect(
      isDisplayWindowOpen(
        {
          startsAt: null,
          endsAt: null,
          displayStartsAt: at("2026-12-01T00:00:00-03:00"),
          displayEndsAt: null,
        },
        at("2027-06-01T12:00:00-03:00")
      )
    ).toBe(true);
  });

  it("sem prazo: janela com início preenchido e fim nulo, antes do início → fechada", () => {
    expect(
      isDisplayWindowOpen(
        {
          startsAt: null,
          endsAt: null,
          displayStartsAt: at("2026-12-20T00:00:00-03:00"),
          displayEndsAt: null,
        },
        NOW
      )
    ).toBe(false);
  });

  it("vigência original inteiramente nula → aberta (sem período)", () => {
    expect(
      isDisplayWindowOpen(
        { startsAt: null, endsAt: null, displayStartsAt: null, displayEndsAt: null },
        NOW
      )
    ).toBe(true);
  });

  it("janela de exibição fechada no passado sobrepõe vigência original aberta → fechada", () => {
    expect(
      isDisplayWindowOpen(
        {
          startsAt: at("2026-11-01T00:00:00Z"),
          endsAt: at("2027-12-31T00:00:00Z"),
          displayStartsAt: at("2026-12-01T00:00:00-03:00"),
          displayEndsAt: at("2026-12-10T00:00:00-03:00"),
        },
        NOW
      )
    ).toBe(false);
  });
});

describe("AUTO_DISPLAY_STATUSES — status veiculáveis (PRT 007)", () => {
  it("veicula ativa, restaurada e agendada", () => {
    expect(AUTO_DISPLAY_STATUSES).toEqual(["ativa", "restaurada", "agendada"]);
  });

  it("pausada/arquivada/encerrada/rascunho NUNCA são veiculados automaticamente", () => {
    for (const blocked of ["pausada", "arquivada", "encerrada", "cancelada", "rascunho", "aguardando", "sem_criativo", "erro"]) {
      expect((AUTO_DISPLAY_STATUSES as readonly string[]).includes(blocked)).toBe(false);
    }
  });
});

describe("computeRestoreFields — restauração sem restrição temporal", () => {
  it("restaura campanha vencida: status restaurada, exibição desde agora e sem prazo", () => {
    const fields = computeRestoreFields(NOW);
    expect(fields.status).toBe("restaurada");
    expect(fields.isActive).toBe(true);
    expect(fields.displayStartsAt.toISOString()).toBe(NOW.toISOString());
    expect(fields.displayEndsAt).toBeNull();
    expect(fields.republishedAt.toISOString()).toBe(NOW.toISOString());
  });

  it("preserva vigência original — computeRestoreFields não toca em startsAt/endsAt", () => {
    const fields = computeRestoreFields(NOW) as unknown as Record<string, unknown>;
    expect(fields).not.toHaveProperty("startsAt");
    expect(fields).not.toHaveProperty("endsAt");
  });
});

describe("computeActivateFields / computeScheduleFields / ações", () => {
  it("ativar → status ativa e is_active true", () => {
    expect(computeActivateFields()).toEqual({ status: "ativa", isActive: true });
  });

  it("agendar → status agendada com janela informada", () => {
    const start = at("2026-12-20T00:00:00-03:00");
    const end = at("2026-12-25T00:00:00-03:00");
    expect(computeScheduleFields(start, end)).toEqual({
      status: "agendada",
      isActive: true,
      displayStartsAt: start,
      displayEndsAt: end,
    });
  });

  it("mapa de ações cobre pausar/ativar/restaurar/arquivar/encerrar/cancelar", () => {
    expect(STATUS_BY_ACTION).toEqual({
      pausar: "pausada",
      ativar: "ativa",
      restaurar: "restaurada",
      arquivar: "arquivada",
      encerrar: "encerrada",
      cancelar: "cancelada",
    });
  });

  it("duplicação não muta o nome original", () => {
    const name = "Campanha Macro de Cotia — Nov/2026 · Topo home";
    expect(duplicatedCampaignName(name)).toBe(`${name} (cópia)`);
  });
});

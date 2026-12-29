import { describe, expect, it } from "vitest";
import {
  actionAllowed,
  brtNaiveToUtc,
  canonicalScopeSnapshot,
  computeCampaignPhase,
  parseScheduledIso,
  scopeSnapshotHash,
  slotConflictSummary,
  snapshotMatches,
  validateScheduleWindow,
  windowsOverlap,
  type SnapshotParts,
} from "@/lib/comercial/janela2/agenda";

/**
 * PRT 020 ADENDO 012 (FASE A) — testes de regras puras.
 * Fixtures SINTÉTICAS e identificadas; nenhum dado real de produção.
 * Fuso fixo America/Sao_Paulo = -03:00 (sem DST desde 2019 — documentado).
 */

const iso = (s: string) => new Date(s);

describe("brtNaiveToUtc — interface BRT → UTC", () => {
  it("converte 31/12 00:00 BRT para 03:00 UTC (offset fixo -03:00)", () => {
    const d = brtNaiveToUtc("2026-12-31T00:00");
    expect(d?.toISOString()).toBe("2026-12-31T03:00:00.000Z");
  });
  it("converte horário com minutos", () => {
    const d = brtNaiveToUtc("2027-01-31T23:45");
    expect(d?.toISOString()).toBe("2027-02-01T02:45:00.000Z");
  });
  it("rejeita data inexistente (30 de fevereiro)", () => {
    expect(brtNaiveToUtc("2026-02-30T10:00")).toBeNull();
  });
  it("rejeita formato inválido", () => {
    expect(brtNaiveToUtc("31/12/2026 00:00")).toBeNull();
    expect(brtNaiveToUtc("2026-12-31")).toBeNull();
  });
});

describe("parseScheduledIso — somente ISO com offset", () => {
  it("aceita Z", () => {
    expect(parseScheduledIso("2026-12-31T03:00:00Z")?.toISOString()).toBe("2026-12-31T03:00:00.000Z");
  });
  it("aceita offset -03:00", () => {
    expect(parseScheduledIso("2026-12-31T00:00:00-03:00")?.toISOString()).toBe("2026-12-31T03:00:00.000Z");
  });
  it("REJEITA string sem fuso (naive)", () => {
    expect(parseScheduledIso("2026-12-31T00:00")).toBeNull();
  });
});

describe("validateScheduleWindow — sem retrodatação, fim exclusivo", () => {
  const now = iso("2026-12-29T15:00:00Z");
  it("aceita janela futura válida", () => {
    expect(validateScheduleWindow(iso("2026-12-31T03:00:00Z"), iso("2027-01-31T03:00:00Z"), now)).toEqual({
      ok: true,
      reason: "valida",
    });
  });
  it("rejeita início no passado (agendamento não retroage)", () => {
    expect(validateScheduleWindow(iso("2026-12-29T14:00:00Z"), null, now).ok).toBe(false);
  });
  it("rejeita início >= fim", () => {
    expect(
      validateScheduleWindow(iso("2027-01-31T03:00:00Z"), iso("2027-01-31T03:00:00Z"), now).reason
    ).toBe("inicio_deve_ser_anterior_ao_fim");
  });
  it("rejeita fim no passado", () => {
    expect(validateScheduleWindow(iso("2027-01-01T03:00:00Z"), iso("2026-12-28T03:00:00Z"), now).reason).toBe(
      "inicio_deve_ser_anterior_ao_fim"
    );
  });
});

describe("computeCampaignPhase — PI 1040.4 (fixture da transição cortesia→contrato)", () => {
  // Janela real da campanha jan2027 (UTC): display 29/12 15:15 → 31/01 03:00;
  // contrato 31/12 03:00 → 31/01 03:00 (exclusivo no fim).
  const base = {
    startsAt: iso("2026-12-31T03:00:00Z"),
    endsAt: iso("2027-01-31T03:00:00Z"),
    displayStartsAt: iso("2026-12-29T15:15:31Z"),
  };
  it("FORA_DE_JANELA antes do início da exibição", () => {
    expect(computeCampaignPhase({ ...base, now: iso("2026-12-29T15:15:30Z") })).toBe("FORA_DE_JANELA");
  });
  it("CORTESIA durante a exibição antes do contrato (29/12 a 30/12)", () => {
    expect(computeCampaignPhase({ ...base, now: iso("2026-12-29T16:00:00Z") })).toBe("CORTESIA");
    expect(computeCampaignPhase({ ...base, now: iso("2026-12-30T23:59:59Z") })).toBe("CORTESIA");
  });
  it("CONTRATUAL a partir de 31/12 00:00 BRT (03:00 UTC)", () => {
    expect(computeCampaignPhase({ ...base, now: iso("2026-12-31T03:00:00Z") })).toBe("CONTRATUAL");
    expect(computeCampaignPhase({ ...base, now: iso("2027-01-15T12:00:00Z") })).toBe("CONTRATUAL");
  });
  it("HISTORICA a partir de 31/01 00:00 BRT (fim exclusivo)", () => {
    expect(computeCampaignPhase({ ...base, now: iso("2027-01-31T03:00:00Z") })).toBe("HISTORICA");
  });
  it("SEM_VIGENCIA sem datas contratuais", () => {
    expect(
      computeCampaignPhase({ now: iso("2027-02-01T00:00:00Z"), startsAt: null, endsAt: null, displayStartsAt: null })
    ).toBe("SEM_VIGENCIA");
  });
});

const parts: SnapshotParts = {
  campaignId: "camp-1",
  period: {
    startsAt: "2026-12-31T03:00:00.000Z",
    endsAt: "2027-01-31T03:00:00.000Z",
    displayStartsAt: "2026-12-29T15:15:31.000Z",
    displayEndsAt: "2027-01-31T03:00:00.000Z",
  },
  slots: [
    { slotId: "s11", number: 11, code: "impacto-premium" },
    { slotId: "s23", number: 23, code: "materia-580" },
  ],
  creatives: [
    { creativeId: "c2", name: "580x400", type: "banner", viewport: "all", width: 580, height: 400, fileUrl: "/uploads/ads/jan2027/580x400.png", active: true },
    { creativeId: "c1", name: "970x250", type: "banner", viewport: "all", width: 970, height: 250, fileUrl: "/uploads/ads/jan2027/970x250.png", active: true },
  ],
  link: { urlTarget: "https://cotia.sp.gov.br/x", whatsapp: null, utm: "src=portal" },
};

describe("snapshot canônico — hash estável e drift (A12-T09)", () => {
  it("ordem de entrada não altera o hash (ordenação determinística)", () => {
    const a = canonicalScopeSnapshot(parts);
    const shuffled = canonicalScopeSnapshot({
      ...parts,
      slots: [...parts.slots].reverse(),
      creatives: [...parts.creatives].reverse(),
    });
    expect(scopeSnapshotHash(a)).toBe(scopeSnapshotHash(shuffled));
    expect(scopeSnapshotHash(a)).toHaveLength(64);
  });
  it("alteração de link invalida o snapshot", () => {
    const a = canonicalScopeSnapshot(parts);
    const b = canonicalScopeSnapshot({
      ...parts,
      link: { ...parts.link, urlTarget: "https://outro.destino.br/" },
    });
    expect(snapshotMatches(a, b)).toBe(false);
  });
  it("alteração de slot invalida o snapshot", () => {
    const a = canonicalScopeSnapshot(parts);
    const b = canonicalScopeSnapshot({ ...parts, slots: parts.slots.slice(0, 1) });
    expect(snapshotMatches(a, b)).toBe(false);
  });
  it("alteração de período invalida o snapshot", () => {
    const a = canonicalScopeSnapshot(parts);
    const b = canonicalScopeSnapshot({
      ...parts,
      period: { ...parts.period, displayStartsAt: "2026-12-30T00:00:00.000Z" },
    });
    expect(snapshotMatches(a, b)).toBe(false);
  });
  it("alteração de peça (fileUrl) invalida o snapshot", () => {
    const a = canonicalScopeSnapshot(parts);
    const b = canonicalScopeSnapshot({
      ...parts,
      creatives: parts.creatives.map((c) =>
        c.creativeId === "c1" ? { ...c, fileUrl: "/uploads/ads/jan2027/970x250-v2.png" } : c
      ),
    });
    expect(snapshotMatches(a, b)).toBe(false);
  });
});

describe("actionAllowed — máquina de estados das ações", () => {
  const now = iso("2026-12-29T15:00:00Z");
  const window = { windowEnd: iso("2027-01-31T03:00:00Z"), now };
  it("publicar_agora bloqueado em encerrada/cancelada/arquivada", () => {
    expect(actionAllowed("encerrada", "publicar_agora", window).ok).toBe(false);
    expect(actionAllowed("cancelada", "publicar_agora", window).ok).toBe(false);
    expect(actionAllowed("arquivada", "publicar_agora", window).ok).toBe(false);
  });
  it("publicar_agora bloqueado quando já veicula", () => {
    expect(actionAllowed("ativa", "publicar_agora", window).reason).toBe("ja_esta_veiculando");
  });
  it("agendar bloqueado em ativa (pausar antes de reagendar)", () => {
    expect(actionAllowed("ativa", "agendar", window).reason).toBe("ativa_nao_reagendada_sem_pausa");
    expect(actionAllowed("agendada", "agendar", window).reason).toBe("ja_agendada");
  });
  it("pausar permitido em ativa/agendada; bloqueado em rascunho", () => {
    expect(actionAllowed("ativa", "pausar", window).ok).toBe(true);
    expect(actionAllowed("agendada", "pausar", window).ok).toBe(true);
    expect(actionAllowed("rascunho", "pausar", window).ok).toBe(false);
  });
  it("retomar somente de pausada", () => {
    expect(actionAllowed("ativa", "retomar", window).reason).toBe("somente_pausada_retoma");
    expect(actionAllowed("pausada", "retomar", window).ok).toBe(true);
  });
  it("retomar bloqueado com janela restante insuficiente (sem reposição de atraso)", () => {
    expect(
      actionAllowed("pausada", "retomar", { windowEnd: iso("2026-12-29T14:00:00Z"), now }).reason
    ).toBe("janela_restante_insuficiente");
  });
  it("cancelar_agendamento somente de agendada", () => {
    expect(actionAllowed("ativa", "cancelar_agendamento", window).ok).toBe(false);
    expect(actionAllowed("agendada", "cancelar_agendamento", window).ok).toBe(true);
  });
  it("encerrar permitido em ativa/agendada/pausada", () => {
    expect(actionAllowed("ativa", "encerrar", window).ok).toBe(true);
    expect(actionAllowed("agendada", "encerrar", window).ok).toBe(true);
    expect(actionAllowed("pausada", "encerrar", window).ok).toBe(true);
    expect(actionAllowed("encerrada", "encerrar", window).ok).toBe(false);
  });
});

describe("slotConflictSummary — capacidade (NULL = sob consulta)", () => {
  it("capacidade NULL → sob_consulta, não bloqueia", () => {
    const r = slotConflictSummary([{ slotNumber: 11, slotName: "Impacto", capacity: null, activeCount: 2, names: ["A", "B"] }]);
    expect(r.ok).toBe(true);
    expect(r.items[0].state).toBe("sob_consulta");
  });
  it("count >= capacidade → conflito", () => {
    const r = slotConflictSummary([{ slotNumber: 11, slotName: "Impacto", capacity: 2, activeCount: 2, names: ["A", "B"] }]);
    expect(r.ok).toBe(false);
    expect(r.items[0].state).toBe("conflito");
  });
  it("vaga disponível → ok", () => {
    const r = slotConflictSummary([{ slotNumber: 11, slotName: "Impacto", capacity: 3, activeCount: 2, names: ["A", "B"] }]);
    expect(r.ok).toBe(true);
    expect(r.items[0].state).toBe("ok");
  });
});

describe("windowsOverlap — sobreposição com fim exclusivo", () => {
  const A = { s: iso("2026-12-01T00:00:00Z"), e: iso("2026-12-31T03:00:00Z") };
  it("sobrepõe quando contígua no fim (fim exclusivo)", () => {
    expect(windowsOverlap(A.s, A.e, iso("2026-12-31T03:00:00Z"), iso("2027-01-31T03:00:00Z"))).toBe(false);
  });
  it("sobrepõe quando interseção real", () => {
    expect(windowsOverlap(A.s, A.e, iso("2026-12-15T00:00:00Z"), iso("2027-01-15T00:00:00Z"))).toBe(true);
  });
  it("sem sobreposição em períodos disjuntos", () => {
    expect(windowsOverlap(A.s, A.e, iso("2027-02-01T00:00:00Z"), iso("2027-03-01T00:00:00Z"))).toBe(false);
  });
  it("abertos sobrepõem", () => {
    expect(windowsOverlap(null, null, null, null)).toBe(true);
  });
});

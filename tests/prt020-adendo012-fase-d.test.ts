import { describe, expect, it } from "vitest";
import {
  painelEstado,
  buildPainelCampanhas,
  buildPainelMetricas,
  filtrarPorPapel,
  acoesPorPapel,
} from "@/lib/comercial/janela2/painel-anunciante";

/**
 * PRT 020 ADENDO 012 — FASE D: painel real do anunciante (regras puras).
 * A12-T24: vínculo ativo/revogado; acesso cruzado negado (só as próprias
 * campanhas entram nas métricas); cortesia separada; RBAC no servidor.
 */

describe("painelEstado — estados explícitos do vínculo", () => {
  it("sem vínculo", () => {
    expect(painelEstado([])).toBe("sem_vinculo");
  });
  it("pendente", () => {
    expect(painelEstado([{ status: "pendente" }])).toBe("pendente");
  });
  it("revogada (existiu, não está mais ativa)", () => {
    expect(painelEstado([{ status: "revogada" }])).toBe("revogada");
  });
  it("ativo vence quando há qualquer vínculo ativo", () => {
    expect(painelEstado([{ status: "revogada" }, { status: "ativa" }])).toBe("ativo");
  });
});

describe("buildPainelCampanhas — fase + cortesia por timestamp real", () => {
  const camp = {
    id: "c1",
    name: "Jan2027",
    status: "agendada",
    startsAt: new Date("2026-12-31T03:00:00Z"),
    endsAt: new Date("2027-01-31T03:00:00Z"),
    displayStartsAt: new Date("2026-12-29T15:15:31Z"),
    displayEndsAt: new Date("2027-01-31T03:00:00Z"),
  };
  it("CORTESIA antes do contrato (cortesia=true, separada)", () => {
    const [c] = buildPainelCampanhas([camp], new Date("2026-12-30T12:00:00Z"));
    expect(c.fase).toBe("CORTESIA");
    expect(c.cortesia).toBe(true);
  });
  it("CONTRATUAL dentro do período (cortesia=false)", () => {
    const [c] = buildPainelCampanhas([camp], new Date("2027-01-10T12:00:00Z"));
    expect(c.fase).toBe("CONTRATUAL");
    expect(c.cortesia).toBe(false);
  });
  it("HISTORICA após o fim exclusivo", () => {
    const [c] = buildPainelCampanhas([camp], new Date("2027-01-31T03:00:00Z"));
    expect(c.fase).toBe("HISTORICA");
  });
});

describe("buildPainelMetricas — somente as PRÓPRIAS campanhas (A12-T24)", () => {
  const windows = new Map([
    ["c1", { startsAt: new Date("2026-12-31T03:00:00Z"), endsAt: new Date("2027-01-31T03:00:00Z"), displayStartsAt: new Date("2026-12-29T15:15:31Z") }],
    ["c2", { startsAt: null, endsAt: null, displayStartsAt: null }],
  ]);
  const own = new Set(["c1"]);
  it("eventos de OUTRA campanha nunca entram", () => {
    const m = buildPainelMetricas(
      [
        { campaignId: "c1", kind: "clique", occurredAt: new Date("2027-01-10T12:00:00Z"), isTest: false, invalid: false },
        { campaignId: "c2", kind: "clique", occurredAt: new Date("2027-01-10T12:00:00Z"), isTest: false, invalid: false },
      ],
      windows,
      own
    );
    expect(m.porFase.CONTRATUAL.clique).toBe(1);
    expect(m.totalValidos).toBe(1);
  });
  it("cortesia segregada (nunca conta como contratual)", () => {
    const m = buildPainelMetricas(
      [
        { campaignId: "c1", kind: "clique", occurredAt: new Date("2026-12-30T12:00:00Z"), isTest: false, invalid: false },
        { campaignId: "c1", kind: "clique", occurredAt: new Date("2027-01-10T12:00:00Z"), isTest: false, invalid: false },
      ],
      windows,
      own
    );
    expect(m.porFase.CORTESIA.clique).toBe(1);
    expect(m.porFase.CONTRATUAL.clique).toBe(1);
  });
  it("teste excluído; CTR N/D sem impressões", () => {
    const m = buildPainelMetricas(
      [
        { campaignId: "c1", kind: "clique", occurredAt: new Date("2027-01-10T12:00:00Z"), isTest: true, invalid: false },
        { campaignId: "c1", kind: "clique", occurredAt: new Date("2027-01-10T13:00:00Z"), isTest: false, invalid: false },
      ],
      windows,
      own
    );
    expect(m.porFase.CONTRATUAL.clique).toBe(1);
    expect(m.ctrContratual).toBe("N/D");
  });
});

describe("filtrarPorPapel / acoesPorPapel — RBAC no servidor", () => {
  it("leitor não recebe seções sem permissão", () => {
    const sections = { dashboard: { a: 1 }, relatorios: { b: 2 }, orcamentos: { c: 3 } };
    const out = filtrarPorPapel("leitor", sections);
    expect(Object.keys(out).sort()).toEqual(["dashboard", "relatorios"]);
  });
  it("gestor não recebe convidar/revogar membros", () => {
    expect(acoesPorPapel("gestor")).not.toContain("convidar_membro");
    expect(acoesPorPapel("proprietario")).toContain("convidar_membro");
  });
});

import { describe, expect, it } from "vitest";
import {
  canTransitionLead,
  canTransitionRenewal,
  normalizeLeadStage,
  renewalDedupKey,
} from "@/lib/comercial/janela2/funnel";

describe("ADENDO DE CONTINUIDADE — D05 funil / D06 renovação", () => {
  it("funil: transições válidas e terminais", () => {
    expect(canTransitionLead("lead", "qualificacao")).toBe(true);
    expect(canTransitionLead("lead", "proposta")).toBe(false);
    expect(canTransitionLead("aceite", "ganho")).toBe(true);
    expect(canTransitionLead("ganho", "perda")).toBe(false);
    expect(canTransitionLead("perda", "lead")).toBe(false);
  });
  it("estágio inválido normaliza para lead (nunca inventado)", () => {
    expect(normalizeLeadStage("qualificacao")).toBe("qualificacao");
    expect(normalizeLeadStage("lixo")).toBe("lead");
    expect(normalizeLeadStage(null)).toBe("lead");
  });
  it("renovação: rascunho→cancelado/concluido; terminais não transitam", () => {
    expect(canTransitionRenewal("rascunho", "concluido")).toBe(true);
    expect(canTransitionRenewal("rascunho", "cancelado")).toBe(true);
    expect(canTransitionRenewal("cancelado", "rascunho")).toBe(false);
  });
  it("dedup da renovação por campanha + mês de referência", () => {
    expect(renewalDedupKey("c1", "2026-01")).toBe("renov:c1:2026-01");
    expect(renewalDedupKey("c1", "2026-02")).not.toBe(renewalDedupKey("c1", "2026-01"));
  });
});

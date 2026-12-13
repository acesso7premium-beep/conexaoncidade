/**
 * PRT 009 · FASE F · AÇÃO 05 — Autonomia publicitária do Super Admin.
 *
 * Matriz de autorização da administração de monetização/ads:
 *   - camada API ads admin (/api/v1/admin/ads/*): guardAdminApi (sessão staff)
 *     + canManageTaxonomy (rank ≥ 4) — coberta por guards/rbac existentes;
 *   - camada network (POST /api/v1/network/monetizacao): após a correção da
 *     ação 05, módulos administrativos (pi, afiliados, assinaturas.plano/
 *     expirar) exigem canManageMonetization (rank ≥ 4 ou papel comercial).
 *
 * Testes POSITIVOS (papéis que administram) e NEGATIVOS (papéis que não).
 * Sem banco: matriz de permissões pura (função).
 */
import { describe, expect, it } from "vitest";
import { canManageMonetization, canManageTaxonomy, isMonetizationAdminReadModule } from "@/lib/auth/permissions";

describe("Ação 05 — matriz de autonomia de monetização/ads", () => {
  const ADMIN_PAPERS = ["administrador", "editor_chefe", "editor", "comercial"] as const;
  const NEGADOS = ["reporter", "colaborador", "social_media", "analista", "leitor"] as const;

  it("POSITIVO — papéis administrativos gerenciam monetização (PI/afiliados/planos)", () => {
    for (const role of ADMIN_PAPERS) {
      expect(canManageMonetization(role), `${role} deve administrar monetização`).toBe(true);
    }
  });

  it("NEGATIVO — papéis não administrativos são recusados (deny-by-default)", () => {
    for (const role of NEGADOS) {
      expect(canManageMonetization(role), `${role} NÃO deve administrar monetização`).toBe(false);
    }
  });

  it("NEGATIVO — papel vazio/desconhecido nunca administra (fail-closed)", () => {
    expect(canManageMonetization("")).toBe(false);
    expect(canManageMonetization("hacker")).toBe(false);
  });

  it("controle — taxonomia (ads admin API) permanece editor+; comercial não gerencia taxonomia", () => {
    expect(canManageTaxonomy("editor")).toBe(true);
    expect(canManageTaxonomy("administrador")).toBe(true);
    expect(canManageTaxonomy("comercial")).toBe(false);
    expect(canManageTaxonomy("reporter")).toBe(false);
    expect(canManageTaxonomy("")).toBe(false);
  });

  it("mapeamento operacional — Super Admin do ecossistema opera com papel editorial administrador", () => {
    // O Super Admin da rede (RBAC superadmin, level 1) autentica na API com a
    // sessão editorial; a autonomia total exige papel "administrador" na sessão.
    expect(canManageMonetization("administrador")).toBe(true);
    expect(canManageTaxonomy("administrador")).toBe(true);
  });
});

describe("PRT 010 FASE D — guarda de LEITURA da monetização (GET)", () => {
  it("pi e afiliados são módulos de leitura administrativa (exigem sessão + papel)", () => {
    expect(isMonetizationAdminReadModule("pi")).toBe(true);
    expect(isMonetizationAdminReadModule("afiliados")).toBe(true);
  });

  it("gamificacao (ranking) e assinaturas (vitrine de planos) permanecem públicos", () => {
    expect(isMonetizationAdminReadModule("gamificacao")).toBe(false);
    expect(isMonetizationAdminReadModule("assinaturas")).toBe(false);
    expect(isMonetizationAdminReadModule(null)).toBe(false);
    expect(isMonetizationAdminReadModule(undefined)).toBe(false);
    expect(isMonetizationAdminReadModule("hacker")).toBe(false);
  });
});

/**
 * NETWORK — testes unitários da matriz RBAC (PRT 004 §09/§15).
 * BLOQUEIO POR PADRÃO: operação não listada = negada.
 */
import { describe, expect, it } from "vitest";
import {
  canOperate,
  isNetworkStaff,
  scopeModeOf,
  RBAC_MATRIX,
  type Operation,
  type Resource,
} from "@/lib/network/rbac";
import { GLOBAL_ROLES, NETWORK_ROLES, isKnownNetworkRole } from "@/lib/network/roles";

describe("RBAC — matriz de permissões", () => {
  it("possui os 18 papéis reconciliados (13 lab → 16 exigidos)", () => {
    expect(NETWORK_ROLES).toHaveLength(18);
    const keys = NETWORK_ROLES.map((r) => r.key);
    // Perfis exigidos pelo §09 presentes:
    for (const k of [
      "superadmin",
      "admin_nacional",
      "admin_franquia",
      "gestor_territorial",
      "representante_institucional",
      "secretario_autorizado",
      "assessor_imprensa",
      "jornalista",
      "editor",
      "admin_veiculo",
      "agencia",
      "anunciante",
      "participante",
      "afiliado",
      "colaborador",
      "leitor",
    ]) {
      expect(keys).toContain(k);
    }
    // Papéis do lab preservados sem equivalente:
    expect(keys).toContain("admin_municipal");
    expect(keys).toContain("representante_comercial");
    expect(new Set(keys).size).toBe(18);
  });

  it("níveis são únicos e ordenáveis", () => {
    const levels = NETWORK_ROLES.map((r) => r.level);
    expect(new Set(levels).size).toBe(18);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
  });

  it("bloqueio por padrão: papel desconhecido é sempre negado", () => {
    expect(canOperate("papel-inventado", "content", "read")).toBe(false);
    expect(canOperate("", "tenant", "update")).toBe(false);
  });

  it("operação não listada para o papel é negada (menor privilégio)", () => {
    const allOps: Operation[] = [
      "create", "read", "update", "delete", "publish",
      "manage_members", "manage_roles", "transfer_ownership",
      "verify", "view_metrics", "view_audit",
    ];
    const allRes: Resource[] = [
      "tenant", "site", "brand", "domain", "territory", "institution",
      "department", "publisher", "journalist", "participant", "affiliate",
      "content", "campaign", "audit",
    ];
    // Leitor: apenas leitura pública — qualquer outra coisa é negada.
    for (const res of allRes) {
      for (const op of allOps) {
        if (res === "content" && op === "read") continue;
        if (res === "site" && op === "read") continue;
        if (res === "brand" && op === "read") continue;
        expect(canOperate("leitor", res, op)).toBe(false);
      }
    }
  });

  it("jornalista NÃO publica (exige editor) — §15 item 5", () => {
    expect(canOperate("jornalista", "content", "create")).toBe(true);
    expect(canOperate("jornalista", "content", "update")).toBe(true);
    expect(canOperate("jornalista", "content", "publish")).toBe(false);
    expect(canOperate("editor", "content", "publish")).toBe(true);
  });

  it("participante NÃO transfere titularidade de site — §15 item 6", () => {
    expect(canOperate("participante", "site", "create")).toBe(true);
    expect(canOperate("participante", "site", "update")).toBe(true);
    expect(canOperate("participante", "site", "transfer_ownership")).toBe(false);
    expect(canOperate("superadmin", "site", "transfer_ownership")).toBe(true);
  });

  it("gestor territorial não tem privilégios nacionais de escrita — §15 item 3", () => {
    expect(scopeModeOf("gestor_territorial")).toBe("territory_scope");
    expect(canOperate("gestor_territorial", "tenant", "update")).toBe(false);
    expect(canOperate("gestor_territorial", "tenant", "manage_roles")).toBe(false);
    expect(canOperate("gestor_territorial", "tenant", "read")).toBe(true);
    expect(canOperate("gestor_territorial", "content", "update")).toBe(false);
  });

  it("secretaria não administra instituição — §15 item 4", () => {
    expect(canOperate("secretario_autorizado", "institution", "update")).toBe(false);
    expect(canOperate("secretario_autorizado", "institution", "manage_members")).toBe(false);
    expect(canOperate("secretario_autorizado", "department", "update")).toBe(true);
    expect(canOperate("representante_institucional", "institution", "manage_members")).toBe(true);
  });

  it("escopos por papel coerentes", () => {
    expect(scopeModeOf("superadmin")).toBe("global");
    expect(scopeModeOf("admin_nacional")).toBe("global");
    expect(scopeModeOf("admin_franquia")).toBe("own_tenant");
    expect(scopeModeOf("participante")).toBe("own");
    expect(scopeModeOf("leitor")).toBe("public");
    expect(GLOBAL_ROLES).toEqual(["superadmin", "admin_nacional"]);
  });

  it("staff da rede exclui perfis de auto-atendimento", () => {
    expect(isNetworkStaff("editor")).toBe(true);
    expect(isNetworkStaff("participante")).toBe(false);
    expect(isNetworkStaff("leitor")).toBe(false);
    expect(isNetworkStaff("anunciante")).toBe(false);
  });

  it("toda chave da matriz é um papel conhecido", () => {
    for (const key of Object.keys(RBAC_MATRIX)) {
      expect(isKnownNetworkRole(key)).toBe(true);
    }
  });
});

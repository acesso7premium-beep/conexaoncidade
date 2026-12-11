/**
 * NETWORK — testes de guardas, contexto e cache (PRT 004 §15).
 * Cobre IDOR/BOLA, escalonamento horizontal e vertical, contexto em
 * workers/filas e namespacing de cache.
 */
import { describe, expect, it } from "vitest";
import {
  assertCan,
  assertSameTenant,
  tenantCacheKey,
  TenantContextError,
  TenantForbiddenError,
  TenantNotFoundError,
} from "@/lib/network/guards";
import {
  getTenantContext,
  hasRole,
  runWithTenantContext,
  type TenantContext,
} from "@/lib/network/tenant-context";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";

function ctx(tenantId: string | null, roleKey: string | null): TenantContext {
  return {
    tenantId,
    tenantSlug: tenantId ? "lab" : null,
    siteId: null,
    userId: "user-1",
    memberships: tenantId && roleKey ? [{ tenantId, roleKey, scopeLevel: "municipal", scopeTerritoryId: null }] : [],
    portalRole: null,
  };
}

describe("Guardas — isolamento por recurso (404 anti-enumeração)", () => {
  it("recurso do próprio tenant passa", async () => {
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      expect(() => assertSameTenant(TENANT_A)).not.toThrow();
    });
  });

  it("recurso de OUTRO tenant → 404 anti-enumeração (não 403) — IDOR", async () => {
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      expect(() => assertSameTenant(TENANT_B)).toThrow(TenantNotFoundError);
    });
  });

  it("assertCan com resourceTenantId alheio → 404 (alteração manual de ID não concede acesso)", async () => {
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      expect(() => assertCan("content", "read", TENANT_B)).toThrow(TenantNotFoundError);
    });
  });

  it("sem contexto de tenant → erro de contexto (fail-closed)", async () => {
    await runWithTenantContext(ctx(null, null), async () => {
      expect(() => assertSameTenant(TENANT_A)).toThrow(TenantContextError);
      expect(() => assertCan("content", "read", TENANT_A)).toThrow(TenantContextError);
    });
  });

  it("sem membership → proibido (bloqueio por padrão)", async () => {
    await runWithTenantContext(ctx(TENANT_A, null), async () => {
      expect(() => assertCan("content", "read")).toThrow(TenantForbiddenError);
    });
  });
});

describe("Guardas — escalonamento de privilégios (BOLA)", () => {
  it("participante não escala para gestão de tenant (vertical)", async () => {
    await runWithTenantContext(ctx(TENANT_A, "participante"), async () => {
      expect(() => assertCan("tenant", "update")).toThrow(TenantForbiddenError);
      expect(() => assertCan("tenant", "manage_roles")).toThrow(TenantForbiddenError);
    });
  });

  it("jornalista não publica (vertical)", async () => {
    await runWithTenantContext(ctx(TENANT_A, "jornalista"), async () => {
      expect(() => assertCan("content", "publish")).toThrow(TenantForbiddenError);
      expect(() => assertCan("content", "create")).not.toThrow();
    });
  });

  it("usuário do tenant B não acessa recurso do tenant A (horizontal)", async () => {
    await runWithTenantContext(ctx(TENANT_B, "admin_franquia"), async () => {
      expect(() => assertSameTenant(TENANT_A)).toThrow(TenantNotFoundError);
    });
  });

  it("papel global ignora filtro de tenant apenas via membership (nunca via corpo)", async () => {
    await runWithTenantContext(ctx(TENANT_A, "superadmin"), async () => {
      expect(() => assertCan("tenant", "update")).not.toThrow();
    });
  });
});

describe("Contexto — workers/filas preservam tenant (PRT §15 item 13)", () => {
  it("propaga o contexto por awaits assíncronos (fila simulada)", async () => {
    const queue: Array<() => Promise<void>> = [];
    const worker = async () => {
      for (const job of queue) await job();
    };
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      queue.push(async () => {
        await new Promise((r) => setTimeout(r, 5)); // trabalho assíncrono
        expect(getTenantContext().tenantId).toBe(TENANT_A);
      });
      await worker();
      expect(getTenantContext().tenantId).toBe(TENANT_A);
    });
  });

  it("contextos aninhados não vazam (tenant B dentro de A)", async () => {
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      await runWithTenantContext(ctx(TENANT_B, "admin_franquia"), async () => {
        expect(getTenantContext().tenantId).toBe(TENANT_B);
      });
      expect(getTenantContext().tenantId).toBe(TENANT_A);
    });
  });

  it("hasRole reflete apenas o tenant ativo", async () => {
    await runWithTenantContext(ctx(TENANT_A, "editor"), async () => {
      expect(hasRole("editor")).toBe(true);
      expect(hasRole("superadmin")).toBe(false);
    });
  });
});

describe("Cache — namespacing por tenant (PRT §15 item 12)", () => {
  it("chaves de tenants diferentes nunca colidem", () => {
    const a = tenantCacheKey("ultimas", TENANT_A);
    const b = tenantCacheKey("ultimas", TENANT_B);
    expect(a).not.toBe(b);
    expect(a).toContain(TENANT_A);
    expect(b).toContain(TENANT_B);
  });

  it("chave pública usa namespace explícito", () => {
    expect(tenantCacheKey("home", null)).toContain("tenant:public");
  });

  it("chave sem tenant usa o contexto ativo", async () => {
    await runWithTenantContext(ctx(TENANT_A, "admin_municipal"), async () => {
      expect(tenantCacheKey("x")).toContain(TENANT_A);
    });
  });
});

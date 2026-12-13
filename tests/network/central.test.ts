import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  getDb: () => null,
}));

import { validateTenantSlug } from "@/lib/network/central";

describe("central (PRT 006) — validação e regras", () => {
  it("slugs válidos", () => {
    expect(validateTenantSlug("osasco")).toBe(true);
    expect(validateTenantSlug("carapicuiba")).toBe(true);
    expect(validateTenantSlug("a1-b2-c3")).toBe(true);
  });

  it("slugs inválidos (maiúsculas, espaços, símbolos, tamanho)", () => {
    expect(validateTenantSlug("Osasco")).toBe(false);
    expect(validateTenantSlug("osasco sp")).toBe(false);
    expect(validateTenantSlug("osasco!")).toBe(false);
    expect(validateTenantSlug("a")).toBe(false);
    expect(validateTenantSlug("a".repeat(60))).toBe(false);
    expect(validateTenantSlug("")).toBe(false);
  });

  it("indicadores retornam null sem banco (sem erro)", async () => {
    const { centralIndicators, listTenants, listTerritories, listDomainsAdmin, listAuditEvents } =
      await import("@/lib/network/central");
    expect(await centralIndicators()).toBeNull();
    expect(await listTenants("x")).toEqual([]);
    expect(await listTerritories()).toEqual([]);
    expect(await listDomainsAdmin()).toEqual([]);
    expect(await listAuditEvents()).toEqual([]);
  });
});

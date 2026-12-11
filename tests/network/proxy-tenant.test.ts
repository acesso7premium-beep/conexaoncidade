import { describe, expect, it } from "vitest";
import { multitenantEnabled, tenantHeadersFromResolution } from "@/lib/network/proxy-tenant";

describe("proxy-tenant (incremento 1)", () => {
  it("sem resolução → sem cabeçalhos (fluxo legado)", () => {
    expect(tenantHeadersFromResolution(null)).toBeNull();
    expect(tenantHeadersFromResolution({ tenantId: "", tenantSlug: null, siteId: null, source: "none" })).toBeNull();
  });

  it("resolução por domínio verificado → cabeçalhos internos corretos", () => {
    const h = tenantHeadersFromResolution({
      tenantId: "t-cotia",
      tenantSlug: "cotia",
      siteId: null,
      source: "domain_verified",
    });
    expect(h).toEqual({ "x-tenant-id": "t-cotia", "x-tenant-slug": "cotia" });
  });

  it("resolução de site → inclui x-site-id", () => {
    const h = tenantHeadersFromResolution({
      tenantId: "t-cotia",
      tenantSlug: null,
      siteId: "s-miniportal",
      source: "domain_verified",
    });
    expect(h).toMatchObject({ "x-tenant-id": "t-cotia", "x-site-id": "s-miniportal" });
  });

  it("flag desligada por padrão (compatibilidade legada)", () => {
    expect(multitenantEnabled()).toBe(false);
  });
});

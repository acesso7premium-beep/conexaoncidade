/**
 * NETWORK — Resolução de tenant por host/domínio (PRT 004 · §06/§12).
 *
 * REGRAS INEGOCIÁVEIS:
 * 1. O domínio enviado pelo cliente JAMAIS é prova de autorização —
 *    ele apenas seleciona QUAL tenant/site a requisição quer enxergar;
 *    a autorização continua sendo validada pela sessão + memberships.
 * 2. Somente domínios com status VERIFICADO ou ATIVO resolvem para um
 *    tenant/site. PENDENTE_VERIFICACAO/SUSPENSO/EXPIRADO = sem resolução
 *    (impede domain takeover antes da verificação de titularidade).
 * 3. Host é normalizado (lowercase, sem porta, sem trailing dot) para
 *    impedir bypass por variação de caixa/porta (host header injection).
 */

import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { domains, sites, tenants } from "@/lib/db/schema/network";

export interface TenantResolution {
  tenantId: string;
  tenantSlug: string | null;
  siteId: string | null;
  /** Fonte da resolução — para auditoria/troubleshooting. */
  source: "domain_verified" | "tenant_domain" | "path_slug" | "none";
}

/** Domínios que podem resolver um tenant (verificado/ativo). */
const RESOLVABLE_DOMAIN_STATUS = ["verificado", "ativo"] as const;

/** Normaliza host: lowercase, remove porta e ponto final. */
export function normalizeHost(host: string | null | undefined): string | null {
  if (!host) return null;
  let h = host.trim().toLowerCase();
  if (h.includes(":")) h = h.split(":")[0]; // remove porta
  if (h.endsWith(".")) h = h.slice(0, -1); // trailing dot (FQDN)
  return h.length > 0 ? h : null;
}

/**
 * Resolve tenant pelo host (via tabela `domains` — somente status
 * verificado/ativo — ou domínio canônico do tenant).
 * Retorna null quando o host não pertence a nenhum tenant ativo.
 */
export async function resolveTenantByHost(host: string | null | undefined): Promise<TenantResolution | null> {
  const normalized = normalizeHost(host);
  if (!normalized) return null;
  const db = getDb();
  if (!db) return null;

  // 1) Domínio registrado (site ou tenant) com titularidade verificada.
  const domainRow = await db.query.domains.findFirst({
    where: and(
      eq(domains.host, normalized),
      inArray(domains.status, RESOLVABLE_DOMAIN_STATUS)
    ),
  });
  if (domainRow) {
    if (domainRow.tenantId) {
      const tenant = await db.query.tenants.findFirst({
        where: eq(tenants.id, domainRow.tenantId),
      });
      if (tenant && tenant.status === "ativo") {
        return {
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          siteId: domainRow.siteId,
          source: "domain_verified",
        };
      }
    }
    if (domainRow.siteId) {
      const site = await db.query.sites.findFirst({
        where: eq(sites.id, domainRow.siteId),
      });
      if (site && site.status === "ativo") {
        return {
          tenantId: site.tenantId,
          tenantSlug: null,
          siteId: site.id,
          source: "domain_verified",
        };
      }
    }
    return null;
  }

  // 2) Domínio canônico do tenant (tenants.domain) — tenant ativo.
  const tenantByDomain = await db.query.tenants.findFirst({
    where: eq(tenants.domain, normalized),
  });
  if (tenantByDomain && tenantByDomain.status === "ativo") {
    return {
      tenantId: tenantByDomain.id,
      tenantSlug: tenantByDomain.slug,
      siteId: null,
      source: "tenant_domain",
    };
  }

  return null;
}

/**
 * Resolução por slug de cidade no path (fallback de desenvolvimento/
 * preview — `/cidade/[slug]`). Nunca ativa domínio; apenas seleciona
 * visualização. Usada também pelos testes de isolamento.
 */
export async function resolveTenantByPathSlug(
  slug: string | null | undefined
): Promise<TenantResolution | null> {
  if (!slug) return null;
  const db = getDb();
  if (!db) return null;
  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
  });
  if (!tenant) return null;
  return {
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    siteId: null,
    source: "path_slug",
  };
}

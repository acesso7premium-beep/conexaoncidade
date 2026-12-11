/**
 * NETWORK — Ligação do proxy com o multi-tenant (PRT 005 · incremento 1).
 *
 * Flag-gated: MULTITENANT_ENABLED=1 liga a resolução de tenant por Host
 * no proxy. Desligado (padrão) = comportamento legado idêntico.
 *
 * REGRAS (herdadas de resolve-tenant.ts):
 * - Host do cliente NUNCA é prova de autorização: apenas seleciona QUAL
 *   tenant/site a requisição quer enxergar; autorização = sessão+memberships.
 * - Somente domínios VERIFICADO/ATIVO resolvem; PENDENTE/SUSPENSO/EXPIRADO
 *   não resolvem (anti domain-takeover).
 * - Sem resolução = segue o fluxo legado (nenhum bloqueio indevido).
 */

import type { TenantResolution } from "@/lib/network/resolve-tenant";

export interface TenantRequestHeaders {
  "x-tenant-id": string;
  "x-tenant-slug"?: string;
  "x-site-id"?: string;
}

/** Converte a resolução em cabeçalhos internos de requisição (puro, testável). */
export function tenantHeadersFromResolution(
  resolution: TenantResolution | null,
): TenantRequestHeaders | null {
  if (!resolution || !resolution.tenantId) return null;
  const headers: TenantRequestHeaders = { "x-tenant-id": resolution.tenantId };
  if (resolution.tenantSlug) headers["x-tenant-slug"] = resolution.tenantSlug;
  if (resolution.siteId) headers["x-site-id"] = resolution.siteId;
  return headers;
}

/** A feature flag global do multi-tenant (única fonte de consulta). */
export function multitenantEnabled(): boolean {
  return process.env.MULTITENANT_ENABLED === "1";
}

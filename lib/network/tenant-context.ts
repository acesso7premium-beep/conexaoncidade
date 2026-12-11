/**
 * NETWORK — Contexto de requisição do tenant (PRT 004 · §06).
 *
 * AsyncLocalStorage propaga o contexto do tenant por toda a cadeia
 * assíncrona da requisição — inclusive workers/filas locais (o contexto
 * viaja com o async context; testado em "workers e filas preservam
 * contexto de tenant").
 *
 * REGRA: o contexto é SEMPRE construído no backend (sessão autenticada +
 * banco) — nunca a partir de dados enviados pelo cliente (domínio,
 * header, corpo da requisição) como prova de autorização.
 */

import { AsyncLocalStorage } from "node:async_hooks";

export interface TenantMembership {
  tenantId: string;
  roleKey: string;
  scopeLevel: string;
  scopeTerritoryId: string | null;
}

export interface TenantContext {
  /** Tenant resolvido para esta requisição (null = público/sem tenant). */
  tenantId: string | null;
  tenantSlug: string | null;
  /** Site resolvido (subdomínio/domínio de site), quando aplicável. */
  siteId: string | null;
  userId: string | null;
  /** Papéis do usuário NESTE tenant (vazios se não for membro). */
  memberships: TenantMembership[];
  /** Papel global do portal (sessão legada) — usado só como referência. */
  portalRole: string | null;
}

const storage = new AsyncLocalStorage<TenantContext>();

/** Contexto padrão para requisições públicas (sem tenant). */
export const PUBLIC_CONTEXT: TenantContext = {
  tenantId: null,
  tenantSlug: null,
  siteId: null,
  userId: null,
  memberships: [],
  portalRole: null,
};

/** Executa `fn` com o contexto fornecido; propaga-se a awaits/workers locais. */
export function runWithTenantContext<T>(ctx: TenantContext, fn: () => Promise<T> | T): Promise<T> {
  return storage.run(ctx, () => Promise.resolve(fn()));
}

/** Contexto ativo (ou contexto público quando fora de qualquer escopo). */
export function getTenantContext(): TenantContext {
  return storage.getStore() ?? PUBLIC_CONTEXT;
}

/** Memberships do usuário no tenant ativo. */
export function activeMemberships(): TenantMembership[] {
  return getTenantContext().memberships;
}

/** O usuário possui algum dos papéis no tenant ativo? */
export function hasRole(...roles: string[]): boolean {
  const memberships = activeMemberships();
  if (memberships.length === 0) return false;
  return memberships.some((m) => roles.includes(m.roleKey));
}

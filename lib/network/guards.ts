/**
 * NETWORK — Guardas de autorização (PRT 004 · §06/§09/§15).
 *
 * - Isolamento por recurso: recurso de OUTRO tenant responde 404
 *   (anti-enumeração — mesmo código de recurso inexistente).
 * - Autorização por papel (matriz RBAC) e por território (escopo).
 * - Papéis vêm da sessão/memberships (backend) — nunca do corpo.
 */

import { canOperate, scopeModeOf, type Operation, type Resource } from "@/lib/network/rbac";
import { getTenantContext } from "@/lib/network/tenant-context";
import { isGlobalRole } from "@/lib/network/roles";

/** Erro de isolamento: 404 anti-enumeração (recurso alheio = inexistente). */
export class TenantNotFoundError extends Error {
  constructor() {
    super("Recurso não encontrado.");
    this.name = "TenantNotFoundError";
  }
}

/** Erro de autorização: 403. */
export class TenantForbiddenError extends Error {
  constructor(message = "Sem permissão para esta ação.") {
    super(message);
    this.name = "TenantForbiddenError";
  }
}

/** Erro de contexto ausente. */
export class TenantContextError extends Error {
  constructor(message = "Contexto de tenant ausente nesta requisição.") {
    super(message);
    this.name = "TenantContextError";
  }
}

/**
 * Garante que o recurso pertence ao tenant ativo da requisição.
 * Recurso de outro tenant → TenantNotFoundError (404 anti-enumeração).
 */
export function assertSameTenant(resourceTenantId: string | null | undefined): void {
  const ctx = getTenantContext();
  if (!ctx.tenantId) throw new TenantContextError();
  if (resourceTenantId !== ctx.tenantId) throw new TenantNotFoundError();
}

/**
 * Autoriza operação sobre recurso do tenant ativo.
 * Papéis globais ignoram o filtro de tenant; os demais exigem
 * membership com permissão na matriz.
 */
export function assertCan(
  resource: Resource,
  operation: Operation,
  resourceTenantId?: string | null
): void {
  const ctx = getTenantContext();
  if (!ctx.tenantId) throw new TenantContextError();
  if (resourceTenantId && resourceTenantId !== ctx.tenantId) {
    throw new TenantNotFoundError();
  }
  const allowed = ctx.memberships.some((m) => {
    if (isGlobalRole(m.roleKey)) return true;
    return canOperate(m.roleKey, resource, operation);
  });
  if (!allowed) throw new TenantForbiddenError();
}

/**
 * Valida escopo territorial de um papel (gestores territoriais).
 * `targetTerritoryId` deve estar dentro da árvore do escopo do membro.
 * (Hierarquia real consultada no banco pelo chamador; aqui a regra é
 * aplicada com o resolvedor de ancestrais injetável — testável.)
 */
export async function assertTerritoryScope(
  targetTerritoryId: string,
  isWithinScope: (scopeTerritoryId: string, targetTerritoryId: string) => Promise<boolean>
): Promise<void> {
  const ctx = getTenantContext();
  const scoped = ctx.memberships.filter((m) => scopeModeOf(m.roleKey) === "territory_scope");
  if (scoped.length === 0) throw new TenantForbiddenError("Papel sem escopo territorial.");
  for (const m of scoped) {
    if (isGlobalRole(m.roleKey)) return;
    if (m.scopeTerritoryId) {
      const ok = await isWithinScope(m.scopeTerritoryId, targetTerritoryId);
      if (ok) return;
    }
  }
  throw new TenantForbiddenError("Território fora do escopo autorizado.");
}

/**
 * Chave de cache com namespace do tenant — impede que cache retorne
 * informações de outro tenant (PRT §15 item 12).
 */
export function tenantCacheKey(base: string, tenantId?: string | null): string {
  const tid = tenantId ?? getTenantContext().tenantId;
  return `tenant:${tid ?? "public"}:${base}`;
}

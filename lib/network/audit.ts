/**
 * NETWORK — Auditoria (PRT 004 · §06/§07).
 *
 * Append-only na prática; delta sanitizado — NUNCA grava segredos,
 * credenciais ou dados pessoais crus (LGPD). Origem registrada como
 * categoria ("web" | "worker" | "fila"), sem IP cru.
 */

import { getDb } from "@/lib/db";
import { networkAuditEvents } from "@/lib/db/schema/network";
import { getTenantContext } from "@/lib/network/tenant-context";

/** Chaves que jamais entram no delta de auditoria. */
const SENSITIVE_KEY_PATTERN =
  /password|senha|secret|token|hash|credential|key|cookie|authorization|cpf|email|phone|telefone|endereco|address|birth|nascimento/i;

/** Sanitiza recursivamente o delta (remove chaves sensíveis). */
export function sanitizeDelta(delta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(delta)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = "[REMOVIDO]";
      continue;
    }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitizeDelta(v as Record<string, unknown>);
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === "object"
          ? sanitizeDelta(item as Record<string, unknown>)
          : item
      );
    } else {
      out[k] = v;
    }
  }
  return out;
}

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  tenantId?: string | null;
  resource: string;
  resourceId?: string | null;
  action: string;
  delta?: Record<string, unknown>;
  origin?: "web" | "worker" | "fila";
}

/** Registra evento de auditoria (sanitizado). Falha de auditoria não derruba o fluxo. */
export async function writeAuditEvent(input: AuditInput): Promise<void> {
  const ctx = getTenantContext();
  const db = getDb();
  if (!db) return;
  const delta = input.delta ? sanitizeDelta(input.delta) : undefined;
  try {
    await db.insert(networkAuditEvents).values({
      actorUserId: input.actorUserId ?? ctx.userId ?? null,
      actorRole:
        input.actorRole ??
        (ctx.memberships.map((m) => m.roleKey).join(",") || null),
      tenantId: input.tenantId ?? ctx.tenantId ?? null,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      action: input.action,
      delta: delta ?? null,
      origin: input.origin ?? "web",
    });
  } catch {
    // Auditoria nunca pode derrubar a operação principal (degradação controlada).
  }
}

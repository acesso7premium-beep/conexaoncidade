/**
 * AUTENTICAÇÃO DA PONTE DE ESCRITA — Conexão ID → Portal (PRT 024 FASE D §7).
 *
 * A chave de serviço (X-Service-Key) NÃO é autorização irrestrita para
 * operações administrativas. Operações de escrita exigem um ATOR ASSINADO:
 *
 *   X-Admin-Actor:     base64url(JSON {u, e, r, t})
 *       u = id do usuário no Conexão ID (string não vazia)
 *       e = e-mail do usuário (identidade rastreável no Portal)
 *       r = papel no Conexão ID (admin|superadmin|editor|redator|publicador)
 *       t = instante da assinatura (ISO 8601) — janela de validade 5 min
 *   X-Admin-Signature: hex(HMAC-SHA256(CONEXAO_ID_SERVICE_KEY, X-Admin-Actor bruto))
 *
 * O Portal revalida em CADA operação: (1) chave de serviço (safeEqual),
 * (2) assinatura HMAC sobre o header bruto, (3) janela de tempo ±5 min
 * (anti-replay de curto prazo), (4) papel conhecido e mapeado, e
 * (5) matriz nativa `can()`/`canTransition()` por operação.
 *
 * O ator é resolvido para uma linha real em `users` (por e-mail, índice
 * único users_email_idx) para que `auditLogs.actorId` e colunas *_by
 * mantenham FK íntegra; usuário inexistente é criado com provider
 * "conexao_id" e o papel PORTAL mapeado (identidade para auditoria —
 * a autorização continua sendo o papel assinado, não o papel salvo).
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema/community";
import { isIdAdminRole, mapIdRoleToPortal, type IdAdminRole } from "@/lib/admin-bridge/roles";

const ACTOR_WINDOW_MS = 5 * 60_000; // ±5 minutos (anti-replay de curto prazo)
const ACTOR_HEADER_MAX_BYTES = 2048;

export interface AdminActor {
  idUserId: string;
  email: string;
  idRole: IdAdminRole;
  portalRole: string;
  signedAt: Date;
}

export type ActorVerifyResult =
  | { ok: true; actor: AdminActor }
  | { ok: false; status: 401 | 403 | 503; error: string };

/** Comparação em tempo constante — o segredo nunca aparece em logs. */
function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function isoToMs(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Verifica chave de serviço + ator assinado. Fail-closed:
 * sem segredo configurado → 503 (ponte de escrita desativada, honesto).
 */
export function verifyAdminActor(
  serviceKeyHeader: string | null,
  actorHeader: string | null,
  signatureHeader: string | null,
  now: Date = new Date()
): ActorVerifyResult {
  const expected = process.env.CONEXAO_ID_SERVICE_KEY ?? "";
  if (!expected) {
    return { ok: false, status: 503, error: "bridge de escrita não configurada neste ambiente" };
  }
  if (!safeEqual(serviceKeyHeader ?? "", expected)) {
    return { ok: false, status: 401, error: "chave de serviço inválida" };
  }
  if (!actorHeader || !signatureHeader || actorHeader.length > ACTOR_HEADER_MAX_BYTES) {
    return { ok: false, status: 401, error: "ator ausente ou inválido" };
  }

  const expectedSig = createHmac("sha256", expected).update(actorHeader).digest("hex");
  if (!safeEqual(signatureHeader, expectedSig)) {
    return { ok: false, status: 401, error: "assinatura do ator inválida" };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(actorHeader, "base64url").toString("utf8"));
  } catch {
    return { ok: false, status: 401, error: "ator malformado" };
  }
  const data = (payload ?? {}) as Record<string, unknown>;

  const u = typeof data.u === "string" ? data.u : "";
  const e = typeof data.e === "string" ? data.e.trim().toLowerCase() : "";
  const r = data.r;
  const signedAtMs = isoToMs(data.t);

  if (!u || !e || !e.includes("@") || e.length > 254) {
    return { ok: false, status: 401, error: "ator com identidade inválida" };
  }
  if (!isIdAdminRole(r)) {
    // Assinatura válida mas papel fora do conjunto administrativo → 403.
    return { ok: false, status: 403, error: "Permissão insuficiente." };
  }
  if (signedAtMs === null || Math.abs(signedAtMs - now.getTime()) > ACTOR_WINDOW_MS) {
    return { ok: false, status: 401, error: "assinatura expirada" };
  }

  const portalRole = mapIdRoleToPortal(r);
  if (!portalRole) {
    return { ok: false, status: 403, error: "Permissão insuficiente." };
  }

  return {
    ok: true,
    actor: {
      idUserId: u,
      email: e,
      idRole: r,
      portalRole,
      signedAt: new Date(signedAtMs),
    },
  };
}

/**
 * Resolve o ator para uma linha real em `users` (cria se necessário).
 * Retorna {actorId, actorRole} no formato WriteContext usado pelos
 * serviços nativos (createArticle/transitionArticle/importAndAutoApprove).
 */
export async function resolveActorUser(actor: AdminActor): Promise<{
  actorId: string | null;
  actorRole: string;
} | null> {
  const db = getDb();
  if (!db) return null;

  const existing = await db.query.users.findFirst({ where: eq(users.email, actor.email) });
  if (existing) {
    return { actorId: existing.id, actorRole: actor.portalRole };
  }

  try {
    const name = actor.email.split("@")[0].replace(/[._-]+/g, " ").trim() || "Usuário Conexão ID";
    const [row] = await db
      .insert(users)
      .values({
        email: actor.email,
        name,
        provider: "conexao_id",
        role: actor.portalRole,
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    if (row) {
      return { actorId: row.id, actorRole: actor.portalRole };
    }
    // Concorrência: outro request criou a linha entre o findFirst e o insert.
    const retry = await db.query.users.findFirst({ where: eq(users.email, actor.email) });
    return retry ? { actorId: retry.id, actorRole: actor.portalRole } : null;
  } catch {
    return null;
  }
}

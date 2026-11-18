/**
 * HELPERS DA PONTE DE ESCRITA (PRT 024 FASE D).
 *
 * Todas as rotas novas de /api/v1/admin/bridge/* (exceto a overview da
 * FASE C, que permanece com o contrato homologado) exigem:
 *   X-Service-Key + X-Admin-Actor + X-Admin-Signature  (ver lib/admin-bridge/auth.ts)
 *
 * Cada rota aplica em seguida a matriz nativa de permissões
 * (can/canManageTaxonomy/canTransition) com o papel PORTAL mapeado.
 */

import { NextResponse, type NextRequest } from "next/server";
import { resolveActorUser, verifyAdminActor } from "@/lib/admin-bridge/auth";

export interface BridgeWriteContext {
  actorId: string;
  actorRole: string;
}

export type AuthOutcome =
  | { ok: true; ctx: BridgeWriteContext }
  | { ok: false; response: NextResponse };

/** Autentica ator assinado e resolve o usuário Portal (identidade p/ auditoria). */
export async function authAdminActor(request: NextRequest): Promise<AuthOutcome> {
  const verified = verifyAdminActor(
    request.headers.get("x-service-key"),
    request.headers.get("x-admin-actor"),
    request.headers.get("x-admin-signature")
  );
  if (!verified.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: verified.error },
        { status: verified.status }
      ),
    };
  }
  const resolved = await resolveActorUser(verified.actor);
  if (!resolved || !resolved.actorId) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 }),
    };
  }
  return { ok: true, ctx: { actorId: resolved.actorId, actorRole: resolved.actorRole } };
}

/** Erro de permissão uniforme (403) — sem detalhes internos. */
export function forbidden() {
  return NextResponse.json({ ok: false, error: "Permissão insuficiente." }, { status: 403 });
}

/**
 * API NETWORK — ações por ativo (D1): ativar (aceite das regras),
 * arquivar (reversível), atualizar identidade (privacidade validada).
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { sites } from "@/lib/db/schema/network";
import { activateAsset, archiveAsset } from "@/lib/network/provisioning";
import { assertNoPersonalData } from "@/lib/network/privacy";
import { writeAuditEvent } from "@/lib/network/audit";
import { apiError } from "@/lib/api/response";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para gerenciar seus ativos.", 401);
  const { id } = await ctx.params;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);

  let body: { action?: string; termsVersion?: string; publicIdentity?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }

  const site = await db.query.sites.findFirst({ where: eq(sites.id, id) });
  if (!site || site.ownerUserId !== session.userId) {
    return apiError("not_found", "Ativo não encontrado.", 404); // anti-enumeração
  }

  switch (body.action) {
    case "ativar": {
      if (!body.termsVersion) return apiError("invalid_request", "termsVersion obrigatório (aceite das regras).", 400);
      const { activatedAt } = await activateAsset(id, session.userId, body.termsVersion);
      return NextResponse.json({ status: "ativo", activatedAt });
    }
    case "arquivar": {
      await archiveAsset(id, session.userId);
      return NextResponse.json({ status: "arquivado" });
    }
    case "identidade": {
      if (!body.publicIdentity) return apiError("invalid_request", "publicIdentity obrigatório.", 400);
      // PRIVACIDADE §10: validação no backend antes de gravar.
      const user = await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, session.userId) });
      assertNoPersonalData(body.publicIdentity, { name: user?.name, email: user?.email });
      await db.update(sites).set({ publicIdentity: body.publicIdentity }).where(eq(sites.id, id));
      await writeAuditEvent({
        actorUserId: session.userId,
        tenantId: site.tenantId,
        resource: "site",
        resourceId: id,
        action: "identidade_atualizada",
      });
      return NextResponse.json({ status: "identidade_atualizada" });
    }
    default:
      return apiError("invalid_request", "Ação desconhecida.", 400);
  }
}

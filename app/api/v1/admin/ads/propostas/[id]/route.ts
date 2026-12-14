import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adProposals } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  canTransitionProposal,
  PROPOSAL_ACTION_MAP,
  type ProposalStatus,
} from "@/lib/comercial/proposals";

/**
 * PRT 020 C05 — JORNADA DE PROPOSTAS (análise → envio → aceite/recusa).
 * Aceite é EXPLÍCITO e vinculado ao snapshot (versão congelada na
 * proposta); nunca gera cobrança, pedido real ou comunicação externa.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{}> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar propostas.", 403);
  }
  const { id } = (await context.params) as { id?: string };
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const action = String(form.get("action") ?? "").trim();
  const db = getDb();
  if (!db || !id) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const target = PROPOSAL_ACTION_MAP[action];
  if (!target) return adminRedirect(`/redacao/visibility/comercial?erro=${encodeURIComponent("Ação desconhecida.")}`);

  const row = await db.query.adProposals.findFirst({ where: eq(adProposals.id, id) });
  if (!row) return apiError("not_found", "Proposta não encontrada.", 404);

  if (!canTransitionProposal(row.status as ProposalStatus, target)) {
    return adminRedirect(`/redacao/visibility/comercial?erro=${encodeURIComponent("Transição inválida para esta proposta.")}`);
  }

  await db
    .update(adProposals)
    .set({
      status: target,
      acceptedAt: target === "aceito" ? new Date() : row.acceptedAt,
    })
    .where(eq(adProposals.id, id));

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "proposta",
    resourceId: id,
    action: `transicao:${target}`,
    origin: "web",
  });

  return adminRedirect(`/redacao/visibility/comercial?ok=${encodeURIComponent(`Proposta ${target}.`)}`);
}

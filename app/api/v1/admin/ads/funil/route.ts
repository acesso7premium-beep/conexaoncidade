import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { leads } from "@/lib/db/schema/indexnow";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { canTransitionLead, normalizeLeadStage } from "@/lib/comercial/janela2/funnel";

/**
 * PRT 020 ADENDO DE CONTINUIDADE — D05: transição de estágio do funil
 * (tabela leads existente — nada duplicado). Auditoria em cada
 * transição; estágio inválido rejeitado; atribuição opcional.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para mover o funil.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/campanhas-relatorios?${q}`);

  const leadId = String(form.get("lead_id") ?? "").trim();
  const stage = normalizeLeadStage(String(form.get("stage") ?? "").trim());
  if (!leadId) return redirect(`erro=${encodeURIComponent("Lead não informado.")}`);
  const lead = await db.query.leads.findFirst({ where: eq(leads.id, leadId) });
  if (!lead) return apiError("not_found", "Lead não encontrado.", 404);

  const from = normalizeLeadStage(lead.stage ?? undefined);
  if (!canTransitionLead(from, stage)) {
    return redirect(`erro=${encodeURIComponent(`Transição inválida: ${from} → ${stage}.`)}`);
  }

  await db
    .update(leads)
    .set({
      stage,
      attributedTo: String(form.get("attributed_to") ?? "").trim() || lead.attributedTo,
      updatedAt: new Date(),
    })
    .where(eq(leads.id, leadId));

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "lead",
    resourceId: leadId,
    action: `funil:${from}:${stage}`,
    origin: "web",
  });

  return redirect(`ok=${encodeURIComponent(`Lead movido para "${stage}".`)}`);
}

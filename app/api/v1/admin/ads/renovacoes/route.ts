import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adRenewalRequests } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { canTransitionRenewal, renewalDedupKey } from "@/lib/comercial/janela2/funnel";

/**
 * PRT 020 ADENDO DE CONTINUIDADE — D06: solicitação INTERNA de
 * renovação. Nunca envia comunicação externa nem cobra; dedup por
 * campanha+mês de referência; cancelamento auditado.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para renovar campanhas.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/campanhas-relatorios?${q}`);
  const action = String(form.get("action") ?? "").trim();
  const id = String(form.get("id") ?? "").trim();

  if (action === "criar") {
    const campaignId = String(form.get("campaign_id") ?? "").trim();
    const referenceMonth = String(form.get("mes_referencia") ?? "").trim();
    if (!campaignId || !/^\d{4}-\d{2}$/.test(referenceMonth)) {
      return redirect(`erro=${encodeURIComponent("Campanha ou mês de referência (AAAA-MM) inválidos.")}`);
    }
    const dedupKey = renewalDedupKey(campaignId, referenceMonth);
    await db
      .insert(adRenewalRequests)
      .values({ campaignId, dedupKey, requestedBy: session.userId })
      .onConflictDoNothing({ target: adRenewalRequests.dedupKey });
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "renovacao", action: `solicitar:${campaignId}:${referenceMonth}`, origin: "web" });
    return redirect(`ok=${encodeURIComponent("Solicitação interna de renovação registrada (rascunho).")}`);
  }

  if (action === "cancelar" && id) {
    const row = await db.query.adRenewalRequests.findFirst({ where: eq(adRenewalRequests.id, id) });
    if (!row) return apiError("not_found", "Solicitação não encontrada.", 404);
    if (!canTransitionRenewal(row.status as never, "cancelado")) {
      return redirect(`erro=${encodeURIComponent("Estado não permite cancelamento.")}`);
    }
    await db.update(adRenewalRequests).set({ status: "cancelado", updatedAt: new Date() }).where(eq(adRenewalRequests.id, id));
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "renovacao", resourceId: id, action: "cancelar", origin: "web" });
    return redirect(`ok=${encodeURIComponent("Solicitação de renovação cancelada.")}`);
  }

  return redirect(`erro=${encodeURIComponent("Ação desconhecida.")}`);
}

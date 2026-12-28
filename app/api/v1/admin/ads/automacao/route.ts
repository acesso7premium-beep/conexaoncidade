import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adCampaignAutomation, adAgentPermissions, adAgentOperations } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { AGENT_OPERATIONS } from "@/lib/comercial/automation/agent-permissions";

const MODES = new Set(["manual", "assistido", "automatico"]);
const POLICIES = new Set(["automatico", "aprovacao_humana"]);

/**
 * PRT 020 ADENDO 002 — configuração de automação:
 * action=modo (campanha: manual|assistido|automatico) ou
 * action=permissao (operação: automatico|aprovacao_humana — PERMANENTE).
 * Toda alteração é auditada e registrada no log do agente.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para configurar automação.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const action = String(form.get("action") ?? "").trim();
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/publicidade-controle?${q}`);

  if (action === "modo") {
    const campaignId = String(form.get("campaign_id") ?? "").trim();
    const mode = String(form.get("mode") ?? "").trim();
    if (!campaignId || !MODES.has(mode)) return redirect(`erro=${encodeURIComponent("Campanha ou modo inválido.")}`);
    const campaign = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    if (!campaign) return redirect(`erro=${encodeURIComponent("Campanha não encontrada.")}`);

    await db
      .insert(adCampaignAutomation)
      .values({ campaignId, mode, updatedBy: session.userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [adCampaignAutomation.campaignId],
        set: { mode, updatedBy: session.userId, updatedAt: new Date() },
      });
    await db.insert(adAgentOperations).values({
      operation: "configurar_campanha",
      decision: "automatico",
      detail: { campaignId, mode, actor: "super_admin" },
    });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "automacao",
      resourceId: campaignId,
      action: `modo:${mode}`,
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Modo de gerenciamento de "${campaign.name}": ${mode}.`)}`);
  }

  if (action === "permissao") {
    const operation = String(form.get("operation") ?? "").trim();
    const policy = String(form.get("policy") ?? "").trim();
    if (!(AGENT_OPERATIONS as readonly string[]).includes(operation) || !POLICIES.has(policy)) {
      return redirect(`erro=${encodeURIComponent("Operação ou política inválida.")}`);
    }
    await db
      .insert(adAgentPermissions)
      .values({ operation, policy, updatedBy: session.userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [adAgentPermissions.operation],
        set: { policy, updatedBy: session.userId, updatedAt: new Date() },
      });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "permissao_agente",
      action: `${operation}:${policy}`,
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Política de "${operation}": ${policy === "automatico" ? "automático" : "aprovação humana"}.`)}`);
  }

  return redirect(`erro=${encodeURIComponent("Ação desconhecida.")}`);
}

import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adCampaignHistoryModes } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

const MODES = new Set(["original", "atual", "nenhuma"]);

/**
 * PRT 020 ADENDO 001 — modo de exibição de campanha histórica.
 * Preferencial: original (peças do período). Auditoria em toda alteração.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para configurar o histórico.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const campaignId = String(form.get("campaign_id") ?? "").trim();
  const mode = String(form.get("mode") ?? "").trim();
  if (!campaignId || !MODES.has(mode)) {
    return adminRedirect(`/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Campanha ou modo inválido.")}`);
  }
  const campaign = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
  if (!campaign) {
    return adminRedirect(`/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Campanha não encontrada.")}`);
  }

  await db
    .insert(adCampaignHistoryModes)
    .values({ campaignId, mode, configuredBy: session.userId, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [adCampaignHistoryModes.campaignId],
      set: { mode, configuredBy: session.userId, updatedAt: new Date() },
    });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "modo_historico",
    resourceId: campaignId,
    action: `modo:${mode}`,
    origin: "web",
  });

  return adminRedirect(
    `/redacao/visibility/publicidade-controle?ok=${encodeURIComponent(`Modo histórico da campanha "${campaign.name}" definido como ${mode}.`)}`
  );
}

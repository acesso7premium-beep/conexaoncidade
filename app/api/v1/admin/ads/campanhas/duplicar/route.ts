import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns, adCampaignSlots, adCreatives } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { duplicatedCampaignName } from "@/lib/ads/admin";

/**
 * PRT 007 — POST /api/v1/admin/ads/campanhas/duplicar
 * Duplica a campanha (configuração + criativos + posicionamentos) em status
 * rascunho — nunca publica automaticamente; o Super Admin escolhe status,
 * datas e janela de exibição na sequência. Datas são preservadas da origem
 * (inclusive passadas — sem restrição temporal, missão item 03).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar campanhas.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const sourceId = String(form.get("id") ?? "").trim();
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const source = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, sourceId),
  });
  if (!source) return apiError("not_found", "Campanha não encontrada.", 404);

  const [copy] = await db
    .insert(adCampaigns)
    .values({
      name: duplicatedCampaignName(source.name),
      advertiser: source.advertiser,
      advertiserId: source.advertiserId,
      productId: source.productId,
      status: "rascunho",
      startsAt: source.startsAt,
      endsAt: source.endsAt,
      displayStartsAt: null,
      displayEndsAt: null,
      registeredAt: new Date(),
      republishedAt: null,
      model: source.model,
      budget: source.budget,
      priority: source.priority,
      isExclusive: false,
      weight: source.weight,
      frequencyCap: source.frequencyCap,
      urlTarget: source.urlTarget,
      whatsapp: source.whatsapp,
      utm: source.utm,
      targeting: source.targeting,
      isActive: false,
    })
    .returning({ id: adCampaigns.id, name: adCampaigns.name });

  const creatives = await db.query.adCreatives.findMany({
    where: eq(adCreatives.campaignId, sourceId),
  });
  for (const cr of creatives) {
    await db.insert(adCreatives).values({
      campaignId: copy.id,
      name: cr.name,
      type: cr.type,
      viewport: cr.viewport,
      width: cr.width,
      height: cr.height,
      aspectRatio: cr.aspectRatio,
      fileUrl: cr.fileUrl,
      alt: cr.alt,
      cta: cr.cta,
      htmlSafe: cr.htmlSafe,
      active: cr.active,
    });
  }

  const links = await db.query.adCampaignSlots.findMany({
    where: eq(adCampaignSlots.campaignId, sourceId),
  });
  for (const link of links) {
    await db
      .insert(adCampaignSlots)
      .values({ campaignId: copy.id, slotId: link.slotId })
      .onConflictDoNothing();
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "campanha",
    resourceId: copy.id,
    action: "duplicar",
    delta: { origem: sourceId, nome: copy.name, criativos: creatives.length },
    origin: "web",
  });

  return adminRedirect(`/redacao/ads/campanhas?ok=${encodeURIComponent(`Campanha duplicada (${creatives.length} criativos copiados).`)}`);
}

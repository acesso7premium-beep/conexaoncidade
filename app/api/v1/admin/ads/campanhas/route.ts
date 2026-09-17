import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns, adCampaignSlots } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";

/**
 * GET/POST /api/v1/admin/ads/campanhas — campanhas (seções 35/36).
 * Segmentação por cidade/editoria/dispositivo/período + frequency cap.
 */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.adCampaigns.findMany({ orderBy: [adCampaigns.createdAt] });
  return ok({ items: rows });
}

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

  const name = String(form.get("name") ?? "").trim();
  const advertiserId = String(form.get("advertiser_id") ?? "") || null;
  const productId = String(form.get("product_id") ?? "") || null;
  if (!name) {
    return adminRedirect(`/redacao/ads/campanhas?erro=${encodeURIComponent("Nome é obrigatório.")}`);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const parseDate = (value: string): Date | null => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const cities = String(form.get("cities") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const categories = String(form.get("categories") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const devices = form.getAll("devices").map(String).filter(Boolean);

  const [campaign] = await db
    .insert(adCampaigns)
    .values({
      name,
      advertiserId,
      productId,
      status: "ativa",
      startsAt: parseDate(String(form.get("starts_at") ?? "")),
      endsAt: parseDate(String(form.get("ends_at") ?? "")),
      model: String(form.get("model") ?? "periodo_fixo"),
      priority: Number.parseInt(String(form.get("priority") ?? "5"), 10) || 5,
      isExclusive: form.get("exclusive") === "on",
      weight: Number.parseInt(String(form.get("weight") ?? "1"), 10) || 1,
      frequencyCap: Number.parseInt(String(form.get("frequency_cap") ?? "0"), 10) || null,
      urlTarget: String(form.get("url_target") ?? "") || null,
      whatsapp: String(form.get("whatsapp") ?? "") || null,
      targeting: {
        cities: cities.length ? cities : undefined,
        categories: categories.length ? categories : undefined,
        devices: devices.length ? devices : undefined,
      },
    })
    .returning({ id: adCampaigns.id });

  const slotCodes = form.getAll("slots").map(String).filter(Boolean);
  for (const code of slotCodes) {
    const slot = await db.query.adSlots.findFirst({
      where: (t, { eq }) => eq(t.code, code),
    });
    if (slot) {
      await db.insert(adCampaignSlots).values({ campaignId: campaign.id, slotId: slot.id }).onConflictDoNothing();
    }
  }

  return adminRedirect(`/redacao/ads/campanhas?criado=1&id=${campaign.id}`);
}

import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns, adCampaignSlots, advertisers } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 007 — BIBLIOTECA PUBLICITÁRIA (missão item 05).
 * GET  /api/v1/admin/ads/campanhas?q=&status=&advertiser=&de=&ate=&municipio=
 *      — busca por título/anunciante/período/município/situação, TODOS os status.
 * POST /api/v1/admin/ads/campanhas — criação SEM restrição temporal
 *      (missão item 03): datas passadas permitidas, janela de exibição
 *      independente da vigência original, status opcional, prioridade/peso.
 */
export async function GET(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const status = (url.searchParams.get("status") ?? "").trim();
  const advertiser = (url.searchParams.get("advertiser") ?? "").trim();
  const municipio = (url.searchParams.get("municipio") ?? "").trim();
  const de = url.searchParams.get("de") ?? "";
  const ate = url.searchParams.get("ate") ?? "";

  const conditions = [];
  if (q) {
    const like = `%${q}%`;
    // Título da campanha OU nome do anunciante (join quando houver filtro de anunciante por texto)
    conditions.push(
      or(
        ilike(adCampaigns.name, like),
        sql`EXISTS (
          SELECT 1 FROM advertisers a
          WHERE a.id = ${adCampaigns.advertiserId} AND a.name ILIKE ${like}
        )`
      )!
    );
  }
  if (status) conditions.push(sql`${adCampaigns.status} = ${status}`);
  if (advertiser) conditions.push(eq(adCampaigns.advertiserId, advertiser));
  if (municipio) {
    conditions.push(
      sql`(${adCampaigns.targeting}->'cities')::jsonb ? ${municipio}`
    );
  }
  const parseBound = (v: string): Date | null => {
    if (!v) return null;
    const d = new Date(`${v}T00:00:00-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const deDate = parseBound(de);
  const ateDate = parseBound(ate);
  if (deDate) {
    // Período: janela de exibição quando houver, senão vigência original
    conditions.push(
      sql`(COALESCE(${adCampaigns.displayEndsAt}, ${adCampaigns.endsAt}) IS NULL
            OR COALESCE(${adCampaigns.displayEndsAt}, ${adCampaigns.endsAt}) >= ${deDate.toISOString()})`
    );
  }
  if (ateDate) {
    conditions.push(
      sql`(COALESCE(${adCampaigns.displayStartsAt}, ${adCampaigns.startsAt}) IS NULL
            OR COALESCE(${adCampaigns.displayStartsAt}, ${adCampaigns.startsAt}) <= ${ateDate.toISOString()})`
    );
  }

  const campaigns = await db.query.adCampaigns.findMany({
    where: conditions.length > 0 ? and(...conditions) : undefined,
    orderBy: [desc(adCampaigns.createdAt)],
  });
  const advertisersRows = await db.query.advertisers.findMany({
    orderBy: [advertisers.name],
  });

  return ok({
    items: campaigns,
    advertisers: advertisersRows,
    filters: { q, status, advertiser, municipio, de, ate },
  });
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
  // PRT 007 — nenhuma regra temporal: datas passadas são PERMITIDAS (a
  // vigência original é dado histórico; a exibição é regida pela janela
  // de exibição ou pelo status manual do Super Admin).
  const cities = String(form.get("cities") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const categories = String(form.get("categories") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const devices = form.getAll("devices").map(String).filter(Boolean);

  const requestedStatus = String(form.get("status") ?? "").trim() || "ativa";
  const allowedStatuses = new Set([
    "rascunho",
    "agendada",
    "ativa",
    "pausada",
    "encerrada",
    "restaurada",
    "arquivada",
  ]);
  const status = allowedStatuses.has(requestedStatus)
    ? (requestedStatus as typeof adCampaigns.$inferInsert.status)
    : "ativa";
  const priority = Number.parseInt(String(form.get("priority") ?? "5"), 10);
  const weight = Number.parseInt(String(form.get("weight") ?? "1"), 10);

  const [campaign] = await db
    .insert(adCampaigns)
    .values({
      name,
      advertiserId,
      productId,
      status,
      startsAt: parseDate(String(form.get("starts_at") ?? "")),
      endsAt: parseDate(String(form.get("ends_at") ?? "")),
      displayStartsAt: parseDate(String(form.get("display_starts_at") ?? "")),
      displayEndsAt: parseDate(String(form.get("display_ends_at") ?? "")),
      registeredAt: new Date(),
      republishedAt: status === "restaurada" ? new Date() : null,
      model: String(form.get("model") ?? "periodo_fixo"),
      priority: Number.isFinite(priority) && priority >= 0 ? priority : 5,
      isExclusive: form.get("exclusive") === "on",
      weight: Number.isFinite(weight) && weight >= 1 ? weight : 1,
      frequencyCap: Number.parseInt(String(form.get("frequency_cap") ?? "0"), 10) || null,
      urlTarget: String(form.get("url_target") ?? "") || null,
      whatsapp: String(form.get("whatsapp") ?? "") || null,
      targeting: {
        cities: cities.length ? cities : undefined,
        categories: categories.length ? categories : undefined,
        devices: devices.length ? devices : undefined,
      },
    })
    .returning({ id: adCampaigns.id, name: adCampaigns.name });

  const slotCodes = form.getAll("slots").map(String).filter(Boolean);
  for (const code of slotCodes) {
    const slot = await db.query.adSlots.findFirst({
      where: (t, { eq }) => eq(t.code, code),
    });
    if (slot) {
      await db.insert(adCampaignSlots).values({ campaignId: campaign.id, slotId: slot.id }).onConflictDoNothing();
    }
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "campanha",
    resourceId: campaign.id,
    action: "criar",
    delta: { name: campaign.name, status, slots: slotCodes },
    origin: "web",
  });

  return adminRedirect(`/redacao/ads/campanhas?criado=1&id=${campaign.id}`);
}

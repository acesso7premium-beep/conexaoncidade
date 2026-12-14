import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import { adSlotPrices } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 019 B09 — publicação de NOVA VERSÃO de preço.
 * Cada POST insere um registro novo (histórico preservado);
 * price_cents vazio ⇒ NULL ⇒ "Sob consulta" (nunca R$ 0 inventado).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar preços.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const slotId = String(form.get("slot_id") ?? "").trim();
  const slot = slotId
    ? await db.query.adSlots.findFirst({ where: eq(adSlots.id, slotId) })
    : undefined;
  if (!slot) {
    return adminRedirect(
      `/redacao/visibility/comercial?erro=${encodeURIComponent("Espaço publicitário inválido.")}`
    );
  }

  const periodDaysRaw = parseInt(String(form.get("period_days") ?? "30"), 10);
  const periodDays =
    Number.isFinite(periodDaysRaw) && periodDaysRaw >= 1 && periodDaysRaw <= 3660
      ? periodDaysRaw
      : 30;

  const priceRaw = String(form.get("price_cents") ?? "").trim();
  const parsed = priceRaw === "" ? null : parseInt(priceRaw, 10);
  const priceCents =
    parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;

  const validToRaw = String(form.get("valid_to") ?? "").trim();
  const validToDate = validToRaw === "" ? null : new Date(validToRaw);
  const validTo = validToDate && !Number.isNaN(validToDate.getTime()) ? validToDate : null;

  const [row] = await db
    .insert(adSlotPrices)
    .values({
      slotId,
      periodDays,
      priceCents,
      validFrom: new Date(),
      validTo,
      createdBy: session.userId,
    })
    .returning({ id: adSlotPrices.id });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "preco",
    resourceId: row.id,
    action: "nova_versao",
    delta: { slotCode: slot.code, periodDays, priceCents: priceCents ?? null },
  });

  return adminRedirect(
    `/redacao/visibility/comercial?ok=${encodeURIComponent(
      `Versão de preço publicada para ${slot.code}.`
    )}`
  );
}

import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns, adCampaignSlots } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  STATUS_BY_ACTION,
  computeRestoreFields,
  computeActivateFields,
  type CampaignAdminAction,
  type CampaignPatchInput,
} from "@/lib/ads/admin";

const ACTIONS: ReadonlySet<CampaignAdminAction> = new Set([
  "pausar",
  "ativar",
  "restaurar",
  "arquivar",
  "encerrar",
  "cancelar",
]);

/**
 * PRT 007 — PATCH /api/v1/admin/ads/campanhas/[id]
 * Autonomia total do Super Admin (missão item 03), preservando guardas:
 * - `action`: pausar | ativar | restaurar | arquivar | encerrar | cancelar
 *   (nenhuma restrição temporal — restaurar/ativar funcionam com datas
 *   passadas e status encerrado/arquivado);
 * - campos: edição de datas (vigência ORIGINAL e janela de EXIBIÇÃO),
 *   prioridade/ordem, peso, exclusividade, URL, WhatsApp, status e
 *   is_active — inclusive "sem prazo" (display_ends_at nulo com
 *   display_starts_at preenchido).
 */
async function handleRequest(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar campanhas.", 403);
  }
  const { id } = await params;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const existing = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, id),
  });
  if (!existing) return apiError("not_found", "Campanha não encontrada.", 404);

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const action = String(form.get("action") ?? "").trim() as CampaignAdminAction;

  // AÇÕES DE STATUS — transições manuais (sem qualquer restrição temporal)
  if (action && ACTIONS.has(action)) {
    const patch: CampaignPatchInput = { status: STATUS_BY_ACTION[action] };
    if (action === "restaurar") {
      const restore = computeRestoreFields();
      patch.displayStartsAt = restore.displayStartsAt;
      patch.displayEndsAt = restore.displayEndsAt;
      patch.republishedAt = restore.republishedAt;
      patch.isActive = true;
    } else if (action === "ativar") {
      Object.assign(patch, computeActivateFields());
    } else if (action === "pausar" || action === "encerrar" || action === "cancelar" || action === "arquivar") {
      patch.isActive = false;
    }

    await db.update(adCampaigns).set(patch).where(eq(adCampaigns.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "campanha",
      resourceId: id,
      action: `status:${action}`,
      delta: { status: patch.status },
      origin: "web",
    });
    return adminRedirect(`/redacao/ads/campanhas?ok=${encodeURIComponent(`Ação "${action}" aplicada à campanha.`)}`);
  }

  // EDIÇÃO DE CAMPOS (datas, janela de exibição, prioridade, etc.)
  const parseDate = (value: string): Date | null => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const has = (key: string) => form.get(key) !== null;
  const text = (key: string): string | null => {
    const v = form.get(key);
    return v === null ? null : String(v).trim() || null;
  };

  const patch: CampaignPatchInput = {};
  if (has("name")) patch.name = String(form.get("name") ?? "").trim();
  if (has("advertiser_id")) patch.advertiserId = text("advertiser_id");
  if (has("product_id")) patch.productId = text("product_id");
  if (has("model")) patch.model = text("model") ?? undefined;
  if (has("url_target")) patch.urlTarget = text("url_target");
  if (has("whatsapp")) patch.whatsapp = text("whatsapp");
  if (has("utm")) patch.utm = text("utm");
  if (has("starts_at")) patch.startsAt = parseDate(String(form.get("starts_at") ?? ""));
  if (has("ends_at")) patch.endsAt = parseDate(String(form.get("ends_at") ?? ""));
  if (has("display_starts_at")) patch.displayStartsAt = parseDate(String(form.get("display_starts_at") ?? ""));
  if (has("display_ends_at")) patch.displayEndsAt = parseDate(String(form.get("display_ends_at") ?? ""));
  if (has("priority")) {
    const p = Number.parseInt(String(form.get("priority") ?? ""), 10);
    if (Number.isFinite(p) && p >= 0) patch.priority = p;
  }
  if (has("weight")) {
    const w = Number.parseInt(String(form.get("weight") ?? ""), 10);
    if (Number.isFinite(w) && w >= 1) patch.weight = w;
  }
  if (has("exclusive")) patch.isExclusive = form.get("exclusive") === "on";
  if (has("is_active")) patch.isActive = form.get("is_active") === "on";
  if (form.get("is_active_off") === "on") patch.isActive = false;
  // PRT 009 B.3/B.1 — galeria pública e fixação em posição
  if (has("gallery_visible")) patch.galleryVisible = form.get("gallery_visible") === "on";
  if (form.get("gallery_visible_off") === "on") patch.galleryVisible = false;
  if (has("is_pinned")) patch.isPinned = form.get("is_pinned") === "on";
  if (form.get("is_pinned_off") === "on") patch.isPinned = false;
  if (has("status")) {
    const s = String(form.get("status") ?? "").trim();
    const allowed = new Set([
      "rascunho",
      "agendada",
      "ativa",
      "pausada",
      "encerrada",
      "restaurada",
      "arquivada",
      "cancelada",
    ]);
    if (allowed.has(s)) {
      patch.status = s as CampaignPatchInput["status"];
      if (s === "restaurada") patch.republishedAt = new Date();
    }
  }
  // Slots (posicionamentos): substituição completa quando enviado
  if (has("slots")) {
    await db.delete(adCampaignSlots).where(eq(adCampaignSlots.campaignId, id));
    const codes = form.getAll("slots").map(String).filter(Boolean);
    for (const code of codes) {
      const slot = await db.query.adSlots.findFirst({
        where: (t, { eq: eqFn }) => eqFn(t.code, code),
      });
      if (slot) {
        await db.insert(adCampaignSlots).values({ campaignId: id, slotId: slot.id }).onConflictDoNothing();
      }
    }
  }

  if (Object.keys(patch).length > 0) {
    await db.update(adCampaigns).set(patch).where(eq(adCampaigns.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "campanha",
      resourceId: id,
      action: "editar",
      delta: patch as Record<string, unknown>,
      origin: "web",
    });
  }

  return adminRedirect(`/redacao/ads/campanhas?ok=${encodeURIComponent("Campanha atualizada.")}`);
}

/** Formulários do painel usam POST — mesma rota atende PATCH e POST (PRT 009 fix 405). */
export const PATCH = handleRequest;
export const POST = handleRequest;

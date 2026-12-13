import { inArray } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  BATCH_ACTIONS,
  computeBatchFields,
  type EditorialAction,
  type EditorialBatchInput,
} from "@/lib/editorial/admin";

/**
 * PRT 009 — POST /api/v1/admin/editorial/articles/lote
 * Operações em lote (FASE K.1): seleção múltipla de conteúdos →
 * republicar, restaurar, pausar, arquivar, encerrar, fixar na home,
 * remover destaque; ou alteração de município/categoria/janela.
 * Cada item é auditado; falha de auditoria não derruba o lote.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para operações em lote.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const ids = form.getAll("ids").map(String).filter(Boolean);
  const action = String(form.get("action") ?? "").trim() as EditorialAction;
  if (ids.length === 0) {
    return adminRedirect(`/redacao/acervo?erro=${encodeURIComponent("Selecione ao menos um conteúdo.")}`);
  }
  if (ids.length > 50) {
    return adminRedirect(`/redacao/acervo?erro=${encodeURIComponent("Máximo de 50 conteúdos por lote.")}`);
  }

  let patch: EditorialBatchInput = {};
  if (action && BATCH_ACTIONS.has(action)) {
    patch = computeBatchFields(action);
  } else {
    // Alteração em lote de campos explícitos (sem action)
    const parseDate = (value: string): Date | null => {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    };
    if (form.get("city_id") !== null) patch.cityId = String(form.get("city_id") ?? "").trim() || null;
    if (form.get("category_id") !== null) patch.categoryId = String(form.get("category_id") ?? "").trim() || null;
    // Janela em lote: aplicada somente quando o INÍCIO é informado
    // (término vazio = sem prazo; campos vazios não zeram janelas existentes).
    const dStartRaw = String(form.get("display_starts_at") ?? "").trim();
    if (dStartRaw) {
      patch.displayStartsAt = parseDate(dStartRaw);
      patch.displayEndsAt = parseDate(String(form.get("display_ends_at") ?? "").trim());
    }
    const d = String(form.get("destaque") ?? "").trim();
    if (["none", "home", "featured", "urgent"].includes(d)) patch.destaque = d as EditorialBatchInput["destaque"];
    if (Object.keys(patch).length === 0) {
      return adminRedirect(`/redacao/acervo?erro=${encodeURIComponent("Nenhuma ação ou campo informado para o lote.")}`);
    }
  }

  const rows = await db.query.articles.findMany({
    where: inArray(articles.id, ids),
    columns: { id: true, title: true },
  });
  const foundIds = new Set(rows.map((r) => r.id));
  const missing = ids.filter((id) => !foundIds.has(id));

  if (foundIds.size > 0) {
    await db
      .update(articles)
      .set({ ...patch, updatedAt: new Date() })
      .where(inArray(articles.id, [...foundIds]));
    for (const row of rows) {
      await writeAuditEvent({
        actorUserId: session.userId,
        actorRole: session.role,
        resource: "artigo",
        resourceId: row.id,
        action: action ? `lote:${action}` : "lote:editar",
        delta: patch as Record<string, unknown>,
        origin: "web",
      });
    }
  }

  const msg = `${foundIds.size} conteúdo(s) atualizado(s)${missing.length ? ` · ${missing.length} id(s) não encontrado(s)` : ""}`;
  return adminRedirect(`/redacao/acervo?ok=${encodeURIComponent(msg)}`);
}

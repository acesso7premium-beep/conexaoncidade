import { eq, inArray } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  STATUS_BY_ACTION,
  computeRepublicationFields,
  computeRestorationFields,
  type EditorialAction,
  type EditorialPatchInput,
} from "@/lib/editorial/admin";

const STATUS_ACTIONS = new Set<EditorialAction>([
  "republicar",
  "restaurar",
  "pausar",
  "arquivar",
  "encerrar",
]);

/**
 * PRT 009 — PATCH /api/v1/admin/editorial/articles/[id]
 * Autonomia editorial do Super Admin (FASE C.3), com guardas preservadas:
 * - `action`: republicar | restaurar | pausar | arquivar | encerrar |
 *   fixar_home | remover_destaque — NENHUMA restrição temporal (missão);
 * - campos: título/chapéu/subtítulo, situação, data original (edição
 *   explícita e auditada — nunca sobrescrita automaticamente), janela de
 *   exibição (término vazio = sem prazo), categoria, município, destaque,
 *   imagem de capa. Histórico completo em article_versions + auditoria.
 */
async function handleRequest(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar conteúdos.", 403);
  }
  const { id } = await params;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const existing = await db.query.articles.findFirst({ where: eq(articles.id, id) });
  if (!existing) return apiError("not_found", "Conteúdo não encontrado.", 404);

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const action = String(form.get("action") ?? "").trim() as EditorialAction;
  const parseDate = (value: string): Date | null => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const has = (key: string) => form.get(key) !== null;
  const text = (key: string): string | null => {
    const v = form.get(key);
    return v === null ? null : String(v).trim() || null;
  };

  const patch: EditorialPatchInput = {};

  // AÇÕES — transições manuais sem restrição temporal (missão item C.3)
  if (action && STATUS_ACTIONS.has(action)) {
    Object.assign(patch, { status: STATUS_BY_ACTION[action as keyof typeof STATUS_BY_ACTION] });
    if (action === "republicar") Object.assign(patch, computeRepublicationFields());
    if (action === "restaurar") Object.assign(patch, computeRestorationFields());
    if (action === "arquivar" || action === "encerrar") patch.archivedAt = new Date();
  } else if (action === "fixar_home") {
    patch.destaque = "home";
  } else if (action === "remover_destaque") {
    patch.destaque = "none";
  }

  // EDIÇÃO DE CAMPOS
  if (has("title")) {
    const t = String(form.get("title") ?? "").trim();
    if (t) patch.title = t;
  }
  if (has("chapeu")) patch.chapeu = text("chapeu");
  if (has("subtitle")) patch.subtitle = text("subtitle");
  // PRT 016 — AEO/SEO: EM RESUMO (uma linha por ponto) + meta título/descrição
  if (has("summary_points")) {
    const pts = String(form.get("summary_points") ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 5);
    patch.summaryPoints = pts.length > 0 ? pts : null;
  }
  if (has("seo_meta_titulo")) patch.seoMetaTitle = text("seo_meta_titulo");
  if (has("seo_meta_descricao")) patch.seoMetaDescription = text("seo_meta_descricao");
  if (has("category_id")) patch.categoryId = text("category_id");
  if (has("city_id")) patch.cityId = text("city_id");
  if (has("image_hero")) patch.imageHero = text("image_hero");
  if (has("published_at")) {
    // Data original: alteração EXPLÍCITA do Super Admin, sempre auditada.
    patch.publishedAt = parseDate(String(form.get("published_at") ?? ""));
  }
  if (has("display_starts_at")) patch.displayStartsAt = parseDate(String(form.get("display_starts_at") ?? ""));
  if (has("display_ends_at")) patch.displayEndsAt = parseDate(String(form.get("display_ends_at") ?? ""));
  if (has("destaque")) {
    const d = String(form.get("destaque") ?? "").trim();
    if (["none", "home", "featured", "urgent"].includes(d)) {
      patch.destaque = d as EditorialPatchInput["destaque"];
    }
  }
  if (has("status")) {
    const s = String(form.get("status") ?? "").trim();
    const allowed = new Set([
      "rascunho",
      "em_apuracao",
      "em_redacao",
      "em_revisao",
      "aprovada",
      "agendada",
      "publicada",
      "atualizada",
      "republicada",
      "restaurada",
      "pausada",
      "encerrada",
      "arquivada",
    ]);
    if (allowed.has(s)) {
      patch.status = s as EditorialPatchInput["status"];
      if (s === "republicada") patch.republishedAt = new Date();
      if (s === "restaurada") patch.restoredAt = new Date();
      if (s === "arquivada" || s === "encerrada") patch.archivedAt = new Date();
    }
  }

  if (Object.keys(patch).length > 0) {
    await db.update(articles).set({ ...patch, updatedAt: new Date() }).where(eq(articles.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "artigo",
      resourceId: id,
      action: action ? `acao:${action}` : "editar",
      delta: patch as Record<string, unknown>,
      origin: "web",
    });
  }

  return adminRedirect(
    `/redacao/acervo?ok=${encodeURIComponent(action ? `Ação "${action}" aplicada ao conteúdo.` : "Conteúdo atualizado.")}`
  );
}

/** Formulários do painel usam POST (form method="post") — mesma rota atende PATCH e POST. */
export const PATCH = handleRequest;
export const POST = handleRequest;

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sources } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { canManageTaxonomy } from "@/lib/auth/permissions";

/**
 * POST /api/v1/admin/radar/sources/{id} — ativa/desativa ou remove fonte.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar fontes.", 403);
  }

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const { id } = await params;
  const action = String(form.get("acao") ?? "");
  const source = await db.query.sources.findFirst({ where: eq(sources.id, id) });
  if (!source) return apiError("not_found", "Fonte não encontrada.", 404);

  if (action === "toggle") {
    await db.update(sources).set({ isActive: !source.isActive }).where(eq(sources.id, id));
    return adminRedirect(request, `/redacao/radar?ok=${encodeURIComponent(source.isActive ? "Fonte desativada." : "Fonte ativada.")}`);
  }
  if (action === "delete") {
    await db.delete(sources).where(eq(sources.id, id));
    return adminRedirect(request, "/redacao/radar?ok=" + encodeURIComponent("Fonte removida."));
  }
  return apiError("invalid_action", "Ação inválida.", 400);
}

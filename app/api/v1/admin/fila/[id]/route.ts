import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { editorialQueue } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";
import type { ArticleInput } from "@/lib/services/article-service";

/**
 * POST /api/v1/admin/fila/{id} — ações do revisor:
 * importar_rascunho (cria rascunho), autoaprovar (publica conforme
 * política da fonte) e ignorar.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const { id } = await params;
  const item = await db.query.editorialQueue.findFirst({ where: eq(editorialQueue.id, id) });
  if (!item) return apiError("not_found", "Item não encontrado.", 404);

  const action = String(form.get("acao") ?? "");

  if (action === "ignorar") {
    await db
      .update(editorialQueue)
      .set({ status: "ignorada", reviewedBy: session.userId, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(editorialQueue.id, id));
    return adminRedirect(`/redacao/fila?ok=${encodeURIComponent("Item ignorado.")}`);
  }

  if (action === "importar_rascunho" || action === "autoaprovar") {
    const normalized = item.normalizedInput as Partial<ArticleInput> | null;
    if (!normalized?.title) {
      return adminRedirect(`/redacao/fila/${id}?erro=${encodeURIComponent("Este item não tem versão normalizada para importar.")}`);
    }

    const result = await importAndAutoApprove({
      sourceId: item.sourceId,
      snapshotId: item.snapshotId,
      normalizedInput: {
        ...normalized,
        slug: normalized.slug ?? undefined,
      } as ArticleInput,
      title: normalized.title,
      url: item.url ?? null,
      audit: item.auditResult as never,
      actor: { actorId: session.userId, actorRole: session.role },
    });

    await db
      .update(editorialQueue)
      .set({
        status: result.status,
        articleId: result.articleId ?? null,
        reviewedBy: session.userId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(editorialQueue.id, id));

    if (result.articleId) {
      return adminRedirect(`/redacao/noticias/${result.articleId}?criado=1`);
    }
    return adminRedirect(`/redacao/fila/${id}?erro=${encodeURIComponent(result.reason ?? "Falha ao processar o item.")}`);
  }

  return apiError("invalid_action", "Ação inválida.", 400);
}

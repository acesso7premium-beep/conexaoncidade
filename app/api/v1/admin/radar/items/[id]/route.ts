import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, radarItems, sources } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { importRadarItem, ignoreRadarItem } from "@/lib/radar/import";

/**
 * GET  /api/v1/admin/radar/items/{id} — detalhe da detecção
 * POST /api/v1/admin/radar/items/{id} — IMPORTAR ou IGNORAR
 * Importar cria RASCUNHO (nunca publicação automática — seção 38).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const { id } = await params;
  const item = await db.query.radarItems.findFirst({ where: eq(radarItems.id, id) });
  if (!item) return apiError("not_found", "Detecção não encontrada.", 404);

  const [source, duplicate, imported] = await Promise.all([
    db.query.sources.findFirst({ where: eq(sources.id, item.sourceId) }),
    item.duplicateOfArticleId
      ? db.query.articles.findFirst({ where: eq(articles.id, item.duplicateOfArticleId) })
      : null,
    item.importedArticleId
      ? db.query.articles.findFirst({ where: eq(articles.id, item.importedArticleId) })
      : null,
  ]);

  return ok({
    id: item.id,
    title: item.title,
    url: item.url,
    excerpt: item.excerpt,
    imageUrl: item.imageUrl,
    publishedAt: item.publishedAt?.toISOString() ?? null,
    status: item.status,
    detectedAt: item.detectedAt.toISOString(),
    source: source ? { id: source.id, name: source.name, url: source.url } : null,
    duplicate: duplicate
      ? { id: duplicate.id, slug: duplicate.slug, title: duplicate.title, score: item.duplicateScore }
      : null,
    imported: imported ? { id: imported.id, slug: imported.slug, title: imported.title } : null,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const { id } = await params;
  const action = String(form.get("acao") ?? "");

  if (action === "ignorar") {
    const result = await ignoreRadarItem({ actorId: session.userId }, id);
    if (!result.ok) {
      return adminRedirect(request, `/redacao/radar/${id}?erro=` + encodeURIComponent(result.error ?? "Falha ao ignorar."));
    }
    return adminRedirect(request, "/redacao/radar?ok=" + encodeURIComponent("Detecção ignorada."));
  }

  if (action === "importar") {
    const result = await importRadarItem(
      { actorId: session.userId, actorRole: session.role },
      id
    );
    if (result.error) {
      return adminRedirect(request, `/redacao/radar/${id}?erro=` + encodeURIComponent(result.error));
    }
    return adminRedirect(
      request,
      `/redacao/noticias/${result.article?.id}?criado=1`
    );
  }

  return apiError("invalid_action", "Ação inválida.", 400);
}

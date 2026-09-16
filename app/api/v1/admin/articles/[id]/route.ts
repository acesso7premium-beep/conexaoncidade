import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { updateArticle } from "@/lib/services/article-service";
import { articleInputFromForm } from "@/lib/services/article-form";
import { toArticleLite } from "@/lib/data/mappers";

/**
 * GET  /api/v1/admin/articles/{id} — dados completos para o editor
 * POST /api/v1/admin/articles/{id} — salva edição (mantém status)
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
  const row = await db.query.articles.findFirst({
    where: eq(articles.id, id),
    with: { category: true, city: true, author: true, topic: true },
  });
  if (!row) return apiError("not_found", "Notícia não encontrada.", 404);

  return ok({
    ...toArticleLite(row),
    status: row.status,
    content: row.content,
    summaryPoints: row.summaryPoints,
    serviceInfo: row.serviceInfo,
    fonte: row.fonte,
    originalUrl: row.originalUrl,
    imageHero: row.imageHero,
    imageOg: row.imageOg,
    imageCard: row.imageCard,
    imageCredit: row.imageCredit,
    seoMetaTitle: row.seoMetaTitle,
    seoMetaDescription: row.seoMetaDescription,
    destaque: row.destaque,
    generateWebStory: row.generateWebStory,
    latitude: row.latitude,
    longitude: row.longitude,
    topic: row.topic ? { slug: row.topic.slug, name: row.topic.name } : null,
    author: row.author ? { slug: row.author.slug, name: row.author.name } : null,
    categoryId: row.categoryId,
    cityId: row.cityId,
    authorId: row.authorId,
    topicId: row.topicId,
    createdBy: row.createdBy,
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
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const { id } = await params;
  const existing = await db.query.articles.findFirst({ where: eq(articles.id, id) });
  if (!existing) return apiError("not_found", "Notícia não encontrada.", 404);

  const isOwner = existing.createdBy === session.userId;
  const result = await updateArticle(
    { actorId: session.userId, actorRole: session.role },
    id,
    articleInputFromForm(form),
    isOwner
  );

  if (result.errors) {
    return adminRedirect(
      request,
      `/redacao/noticias/${id}?erro=` + encodeURIComponent(result.errors.map((e) => e.message).join(" "))
    );
  }
  return adminRedirect(request, `/redacao/noticias/${id}?salvo=1`);
}

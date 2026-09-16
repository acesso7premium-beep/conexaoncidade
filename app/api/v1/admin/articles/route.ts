import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok, paginated, parsePagination } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { createArticle, listArticlesAdmin } from "@/lib/services/article-service";
import { articleInputFromForm } from "@/lib/services/article-form";

/**
 * GET  /api/v1/admin/articles — listagem administrativa (todos os status)
 * POST /api/v1/admin/articles — cria notícia (rascunho)
 */
export async function GET(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const { searchParams } = new URL(request.url);
  const { page, limit } = parsePagination(searchParams);
  const result = await listArticlesAdmin({
    page,
    limit,
    status: searchParams.get("status") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });
  return ok(paginated(result.items, result.total, { page, limit }));
}

export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const result = await createArticle(
    { actorId: session.userId, actorRole: session.role },
    articleInputFromForm(form)
  );

  if (result.errors) {
    return adminRedirect(
      request,
      "/redacao/noticias/nova?erro=" + encodeURIComponent(result.errors.map((e) => e.message).join(" "))
    );
  }
  return adminRedirect(request, `/redacao/noticias/${result.article?.id}?criado=1`);
}

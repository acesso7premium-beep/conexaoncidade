import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok } from "@/lib/api/response";
import { getArticleDetail } from "@/lib/data/article";

/**
 * GET /api/v1/articles/{slug} — matéria completa com EM RESUMO,
 * SERVIÇO, tags e localização (fonte única: lib/data/article).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const rate = checkRateLimit(request, "article-detail");
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições. Tente novamente em instantes.", 429);
  }

  const { slug } = await params;
  const article = await getArticleDetail(slug);
  if (!article) {
    return apiError("not_found", "Notícia não encontrada.", 404);
  }

  return ok(article);
}

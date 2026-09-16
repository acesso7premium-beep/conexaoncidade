import { queryArticles } from "@/lib/data/articles";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok, paginated, parsePagination } from "@/lib/api/response";

/**
 * GET /api/v1/articles
 * Filtros: ?cidade= &categoria= &tema= &q= &destaque= &page= &limit=
 */
export async function GET(request: Request) {
  const rate = checkRateLimit(request, "articles");
  if (!rate.allowed) {
    return apiError(
      "rate_limited",
      "Muitas requisições. Tente novamente em instantes.",
      429
    );
  }

  const { searchParams } = new URL(request.url);
  const { page, limit } = parsePagination(searchParams);

  const result = await queryArticles({
    page,
    limit,
    citySlug: searchParams.get("cidade") ?? undefined,
    categorySlug: searchParams.get("categoria") ?? undefined,
    topicSlug: searchParams.get("tema") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    destaque: searchParams.get("destaque") ?? undefined,
  });

  return ok(paginated(result.items, result.total, { page, limit }));
}

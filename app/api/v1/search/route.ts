import { queryArticles } from "@/lib/data/articles";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok, parsePagination } from "@/lib/api/response";

/**
 * GET /api/v1/search?q= — busca rápida (seção 30).
 * Hoje: ILIKE em título, chapéu, subtítulo e conteúdo.
 * Fase 7: PostgreSQL Full Text Search dedicada; Fase 16: busca vetorial/IA.
 */
export async function GET(request: Request) {
  const rate = checkRateLimit(request, "search", { limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições. Tente novamente em instantes.", 429);
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  if (!q) {
    return apiError("invalid_query", "Informe o parâmetro ?q= para buscar.", 400);
  }

  const { page, limit } = parsePagination(searchParams);
  const result = await queryArticles({
    page,
    limit,
    q,
    citySlug: searchParams.get("cidade") ?? undefined,
    categorySlug: searchParams.get("categoria") ?? undefined,
  });

  return ok({
    query: q,
    articles: result.items,
    total: result.total,
    page,
    limit,
    pages: result.pages,
    // Busca semântica com IA chega na Fase 16 ("Pergunte ao Conexão").
    semantic: { available: false },
  });
}

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTags, tags } from "@/lib/db/schema/taxonomy";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok } from "@/lib/api/response";
import { toArticleLite } from "@/lib/data/mappers";
import type { ArticleDetail } from "@/lib/types/content";

/**
 * GET /api/v1/articles/{slug} — matéria completa com EM RESUMO,
 * SERVIÇO, tags e localização (contrato da página da notícia, Fase 5).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const rate = checkRateLimit(request, "article-detail");
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições. Tente novamente em instantes.", 429);
  }

  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }

  const { slug } = await params;
  const row = await db.query.articles.findFirst({
    where: eq(articles.slug, slug),
    with: { category: true, city: true, author: true },
  });
  if (!row) {
    return apiError("not_found", "Notícia não encontrada.", 404);
  }

  const tagRows = await db
    .select({ name: tags.name })
    .from(articleTags)
    .innerJoin(tags, eq(articleTags.tagId, tags.id))
    .where(eq(articleTags.articleId, row.id));

  const detail: ArticleDetail = {
    ...toArticleLite(row),
    content: row.content,
    summaryPoints: row.summaryPoints,
    serviceInfo: row.serviceInfo,
    latitude: row.latitude,
    longitude: row.longitude,
    fonte: row.fonte,
    originalUrl: row.originalUrl,
    author: row.author
      ? {
          slug: row.author.slug,
          name: row.author.name,
          photoUrl: row.author.photoUrl,
          bio: row.author.bio,
        }
      : null,
    tags: tagRows.map((t) => t.name),
    viewsCount: row.viewsCount,
  };

  return ok(detail);
}

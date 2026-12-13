import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema/business";
import { articles } from "@/lib/db/schema/editorial";
import { toArticleLite } from "@/lib/data/mappers";
import type { RankingItem } from "@/lib/types/content";

/**
 * ANALYTICS EDITORIAL (seções 11/47/20) — coleta e agregação reais.
 * Anti-fraude na COLETA: uma mesma sessão só conta uma visualização por
 * matéria a cada 30 minutos (refresh repetitivo não conta — seção 11).
 */

export const VIEW_DEDUP_WINDOW_MS = 30 * 60 * 1000; // 30 minutos

export type MostReadPeriod = "agora" | "24h" | "7d" | "30d";

const PERIOD_WINDOWS: Record<MostReadPeriod, number> = {
  agora: 60 * 60 * 1000, // última hora
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

/**
 * Registra uma visualização legítima.
 * `sessionKey` deduplica por sessão (cookie no cliente) e por matéria
 * dentro da janela — refresh não infla o ranking.
 */
export async function recordArticleView(input: {
  articleId: string;
  sessionKey: string;
  device?: string | null;
}): Promise<void> {
  const db = getDb();
  if (!db) return;
  const cutoff = new Date(Date.now() - VIEW_DEDUP_WINDOW_MS);

  const recent = await db.query.analyticsEvents.findFirst({
    where: (t, { and, eq, gte }) =>
      and(
        eq(t.eventType, "view"),
        eq(t.articleId, input.articleId),
        eq(t.sessionId, input.sessionKey),
        gte(t.createdAt, cutoff)
      ),
  });
  if (recent) return; // refresh repetitivo — não conta

  await db.insert(analyticsEvents).values({
    eventType: "view",
    articleId: input.articleId,
    sessionId: input.sessionKey,
    device: input.device ?? null,
  });
}

/** Agrega as mais lidas do período (apenas visualizações legítimas). */
export async function getMostRead(period: MostReadPeriod, limit = 5): Promise<RankingItem[]> {
  const db = getDb();
  if (!db) return [];
  const windowStart = new Date(Date.now() - PERIOD_WINDOWS[period]);

  const rows = await db
    .select({
      articleId: analyticsEvents.articleId,
      views: count(analyticsEvents.id),
    })
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.eventType, "view"),
        gte(analyticsEvents.createdAt, windowStart)
      )
    )
    .groupBy(analyticsEvents.articleId)
    .orderBy(desc(count(analyticsEvents.id)))
    .limit(limit);

  const articleIds = rows.map((row) => row.articleId).filter((id): id is string => Boolean(id));
  if (articleIds.length === 0) return [];

  const articleRows = await db.query.articles.findMany({
    where: inArray(articles.id, articleIds),
    with: { category: true, city: true },
  });

  const byId = new Map(articleRows.map((row) => [row.id, row]));
  return rows
    .map((row, index) => {
      const article = row.articleId ? byId.get(row.articleId) : null;
      if (!article) return null;
      return {
        position: index + 1,
        article: toArticleLite(article),
      };
    })
    .filter((item): item is RankingItem => item !== null);
}

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { radarItems, sources } from "@/lib/db/schema/editorial";
import { contentHash, parseFeed, type FeedItem } from "@/lib/radar/parser";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { extractListingItems } from "@/lib/municipal/connector";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";

/**
 * VERIFICADOR DO RADAR (seções 37/38) — busca cada fonte ativa, extrai
 * as publicações e registra NOVAS detecções no inbox.
 * NUNCA publica automaticamente — a redação decide.
 */

const FETCH_TIMEOUT_MS = 15_000;

export interface CheckSourceResult {
  sourceName: string;
  fetched: number;
  newItems: number;
  error?: string;
}

export async function checkSource(sourceId: string): Promise<CheckSourceResult> {
  const db = getDb();
  if (!db) return { sourceName: "", fetched: 0, newItems: 0, error: "Banco indisponível." };

  const source = await db.query.sources.findFirst({ where: eq(sources.id, sourceId) });
  if (!source) return { sourceName: "", fetched: 0, newItems: 0, error: "Fonte não encontrada." };

  const result: CheckSourceResult = { sourceName: source.name, fetched: 0, newItems: 0 };

  try {
    // Conector HTML (fontes municipais sem feed — PRT 024 G2): lista estática.
    // Conector padrão: feed RSS/Atom (parseFeed).
    let items: FeedItem[];
    let payload: Record<string, unknown>;
    if (source.type === "html") {
      const html = await fetchPageSafe(source.url);
      const cfg = (source.config ?? {}) as { linkPattern?: string };
      items = extractListingItems(html, source.url, { linkPattern: cfg.linkPattern });
      payload = { kind: "html-listing" };
    } else {
      const response = await fetch(source.url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "User-Agent": "ConexaoRadar/1.0 (+https://portal.conexaonacidade.com.br)" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const feed = parseFeed(await response.text());
      items = feed.items;
      payload = { feedTitle: feed.title };
    }
    result.fetched = items.length;

    for (const item of items.slice(0, 30)) {
      const hash = contentHash(item.title, item.url);
      const exists = await db.query.radarItems.findFirst({
        where: (t, { and }) => and(eq(t.sourceId, source.id), eq(t.contentHash, hash)),
      });
      if (exists) continue;

      // Detecção de duplicidade contra o acervo (seção 39) — sinaliza, não decide.
      const duplicate = await findDuplicateArticle({ url: item.url, title: item.title });

      await db
        .insert(radarItems)
        .values({
          sourceId: source.id,
          title: item.title,
          url: item.url,
          excerpt: item.excerpt,
          imageUrl: item.imageUrl,
          publishedAt: item.publishedAt,
          contentHash: hash,
          duplicateOfArticleId: duplicate?.articleId ?? null,
          duplicateScore: duplicate?.score ?? null,
          payload,
        })
        .onConflictDoNothing({ target: [radarItems.sourceId, radarItems.contentHash] });
      result.newItems += 1;
    }

    await db
      .update(sources)
      .set({ lastCheckedAt: new Date(), lastError: null })
      .where(eq(sources.id, source.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    result.error = message;
    await db
      .update(sources)
      .set({ lastCheckedAt: new Date(), lastError: message })
      .where(eq(sources.id, source.id));
  }

  return result;
}

export interface CheckAllResult {
  checked: number;
  results: CheckSourceResult[];
}

/** Verifica todas as fontes ativas (usado pelo CLI e pelo botão do CMS). */
export async function checkAllSources(): Promise<CheckAllResult> {
  const db = getDb();
  if (!db) return { checked: 0, results: [] };

  const active = await db.query.sources.findMany({
    where: eq(sources.isActive, true),
  });

  const results: CheckSourceResult[] = [];
  for (const source of active) {
    results.push(await checkSource(source.id));
  }
  return { checked: active.length, results };
}

import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { liveUpdates } from "@/lib/db/schema/editorial";
import { videos } from "@/lib/db/schema/media";
import { getProvider } from "@/lib/providers/registry";
import { queryArticles } from "@/lib/data/articles";
import { getLang } from "@/lib/i18n";
import type {
  ArticleLite,
  DataResult,
  HeroArticle,
  LiveUpdate,
  TopicSummary,
  VideoItem,
  WeatherData,
} from "@/lib/types/content";

/**
 * CAMADA DE DADOS DA HOME (Fase 3 — conectada ao PostgreSQL).
 *
 * Cada função captura seu próprio erro e retorna um DataResult honesto:
 * - "ok": conteúdo real do banco;
 * - "empty": banco conectado, mas sem conteúdo publicado;
 * - "unconfigured": banco não configurado no ambiente;
 * - "error": falha na consulta — a seção falha isoladamente (seções 63/64).
 */

function toResult<T>(items: T[], emptyMessage: string): DataResult<T> {
  if (items.length === 0) {
    return { items: [], status: "empty", message: emptyMessage };
  }
  return { items, status: "ok" };
}

function toDataResult<T>(
  promise: Promise<T[]>,
  emptyMessage: string
): Promise<DataResult<T>> {
  return promise
    .then((items) => toResult(items, emptyMessage))
    .catch((error) => {
      console.error("[home-data]", error);
      return {
        items: [],
        status: "error",
        message: "Não foi possível atualizar esta seção.",
      };
    });
}

function isUnconfigured(): boolean {
  return getDb() === null;
}

/**
 * DESTAQUE_AUTOMATICO (HOME-02, 07/10/2026): a manchete principal e a
 * MAIS RECENTE publicada — mesma fonte canonica de "AO VIVO" e
 * "Ultimas noticias" (queryArticles), sem filtro de destaque manual.
 * O campo destaque (featured/home/urgent) foi PRESERVADO no painel e
 * no schema para fixacao editorial futura (DESTAQUE_EDITORIAL); por
 * padrao a Home nao o consulta (acao explicita re-ligara o override).
 */
export function highlightsFromLatest<T>(items: T[], secondaryCount = 6): {
  main: T | null;
  secondary: T[];
} {
  return { main: items[0] ?? null, secondary: items.slice(1, 1 + secondaryCount) };
}

export async function getHeroArticles(): Promise<DataResult<HeroArticle>> {
  const result = await queryArticles({ page: 1, limit: 1, lang: await getLang() }).catch(
    () => null
  );
  if (!result) {
    return { items: [], status: "error", message: "Não foi possível atualizar esta seção." };
  }
  if (isUnconfigured()) {
    return {
      items: [],
      status: "unconfigured",
      message: "A redação ainda não publicou notícias",
    };
  }
  return toResult(result.items, "A redação ainda não publicou notícias");
}

export async function getSecondaryArticles(): Promise<DataResult<ArticleLite>> {
  // 7 itens: o primeiro e a manchete principal (dedup por construcao —
  // mesma query canonica ordenada); os 6 seguintes preenchem os cards
  // secundarios em ordem cronologica decrescente (o 6o preserva o grid
  // visual atual de 2 colunas — sem redesenho da Home).
  const result = await queryArticles({ page: 1, limit: 7, lang: await getLang() }).catch(
    () => null
  );
  if (!result) {
    return { items: [], status: "error", message: "Não foi possível atualizar esta seção." };
  }
  return toResult(highlightsFromLatest(result.items).secondary, "");
}

export async function getLiveUpdates(): Promise<DataResult<LiveUpdate>> {
  return toDataResult(
    (async () => {
      const db = getDb();
      if (!db) return [];
      const rows = await db.query.liveUpdates.findMany({
        where: eq(liveUpdates.isActive, true),
        with: { city: true, category: true },
        orderBy: [desc(liveUpdates.time)],
        limit: 8,
      });
      return rows.map((row) => ({
        id: row.id,
        time: row.time.toISOString(),
        title: row.title,
        description: row.description,
        imageUrl: row.imageUrl,
        city: row.city
          ? { slug: row.city.slug, name: row.city.name, state: row.city.state ?? undefined }
          : null,
        local: row.local,
        category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
        url: row.url,
        priority: row.priority,
      }));
    })(),
    "Sem atualizações do Conexão Agora no momento"
  );
}

export async function getLatestArticles(limit = 8): Promise<DataResult<ArticleLite>> {
  const result = await queryArticles({ page: 1, limit }).catch(() => null);
  if (!result) {
    return { items: [], status: "error", message: "Não foi possível atualizar esta seção." };
  }
  if (isUnconfigured()) {
    return {
      items: [],
      status: "unconfigured",
      message: "As últimas notícias aparecerão aqui",
    };
  }
  return toResult(result.items, "Nenhuma notícia publicada ainda");
}

export async function getFeaturedVideos(): Promise<DataResult<VideoItem>> {
  return toDataResult(
    (async () => {
      const db = getDb();
      if (!db) return [];
      const rows = await db.query.videos.findMany({
        orderBy: [desc(videos.publishedAt), desc(videos.createdAt)],
        limit: 3,
      });
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        videoUrl: row.videoUrl,
        embedUrl: row.embedUrl,
        thumbnailUrl: row.thumbnailUrl,
        durationSec: row.durationSec,
        type: row.type,
        isLive: row.isLive,
        publishedAt: row.publishedAt?.toISOString(),
      }));
    })(),
    "Vídeos em preparação"
  );
}

export async function getExplains(): Promise<DataResult<TopicSummary>> {
  const result = await queryArticles({ categorySlug: "explica", page: 1, limit: 6 }).catch(
    () => null
  );
  if (!result) {
    return { items: [], status: "error", message: "Não foi possível atualizar esta seção." };
  }
  if (isUnconfigured()) {
    return { items: [], status: "unconfigured" };
  }
  const items: TopicSummary[] = result.items.map((article) => ({
    slug: article.slug,
    name: article.title,
    description: article.subtitle,
  }));
  return toResult(items, "Explicações em preparação");
}

export async function getWeather(citySlug: string): Promise<WeatherData | null> {
  const provider = getProvider("weather");
  if (!provider) return null;
  try {
    return await provider.current(citySlug);
  } catch {
    // Clima falha isoladamente — a home continua (seção 64).
    return null;
  }
}

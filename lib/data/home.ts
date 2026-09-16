import type {
  ArticleLite,
  DataResult,
  HeroArticle,
  LiveUpdate,
  RankingItem,
  TopicSummary,
  VideoItem,
  WeatherData,
} from "@/lib/types/content";

/**
 * CAMADA DE DADOS DA HOME — contrato das seções.
 *
 * Fase 3 substituirá os retornos vazios por chamadas à API interna
 * (que lê do PostgreSQL via Drizzle). Até lá, cada seção recebe
 * `status: "unconfigured"` e renderiza estado vazio honesto —
 * a home nunca fica com áreas em branco (seções 63/64).
 *
 * Regra de resiliência: cada função captura seu próprio erro e
 * retorna `status: "error"` — a falha de uma seção não derruba a home.
 */

export async function getHeroArticles(): Promise<DataResult<HeroArticle>> {
  // Fase 3: artigos com destaque = "manchete" | "secundaria", ordenados
  // por prioridade editorial e published_at DESC.
  return {
    items: [],
    status: "unconfigured",
    message: "A redação ainda não publicou manchetes",
  };
}

export async function getSecondaryArticles(): Promise<DataResult<ArticleLite>> {
  // Fase 3: 2 a 3 notícias secundárias (destaque = "secundaria" ou mais recentes).
  return { items: [], status: "unconfigured" };
}

export async function getLiveUpdates(): Promise<DataResult<LiveUpdate>> {
  // Fase 3: live_updates ativos ordenados por time DESC (limite ~8).
  return {
    items: [],
    status: "unconfigured",
    message: "Sem atualizações do Conexão Agora no momento",
  };
}

export async function getLatestArticles(limit = 8): Promise<DataResult<ArticleLite>> {
  // Fase 3: artigos publicados ordenados por published_at DESC com paginação.
  void limit;
  return {
    items: [],
    status: "unconfigured",
    message: "As últimas notícias aparecerão aqui",
  };
}

export async function getMostRead(
  period: "agora" | "24h" | "7d" | "30d"
): Promise<DataResult<RankingItem>> {
  // Fase 15: ranking do analytics interno, filtrando visualizações
  // fraudulentas e refresh repetitivo (seção 11).
  void period;
  return {
    items: [],
    status: "unconfigured",
    message: "Ranking será calculado pelo analytics interno (Fase 15)",
  };
}

export async function getFeaturedVideos(): Promise<DataResult<VideoItem>> {
  // Fase 12: vídeos publicados (tipo e curadoria editorial).
  return { items: [], status: "unconfigured" };
}

export async function getExplains(): Promise<DataResult<TopicSummary>> {
  // Fase 12: artigos da vertical Conexão Explica.
  return { items: [], status: "unconfigured" };
}

export async function getWeather(citySlug: string): Promise<WeatherData | null> {
  // Fase 3: WeatherProvider via getProvider("weather").
  void citySlug;
  return null;
}

/**
 * DTOs de conteúdo — contrato público entre API, banco e componentes.
 * Estes tipos são o formato que a Fase 3 (API) deve produzir.
 * Componentes visuais NUNCA importam o banco diretamente.
 */

export type DataStatus = "ok" | "empty" | "unconfigured" | "error";

export interface DataResult<T> {
  items: T[];
  status: DataStatus;
  /** Mensagem curta exibida em estados vazios/erro. */
  message?: string;
}

export interface CategoryRef {
  slug: string;
  name: string;
}

export interface CityRef {
  slug: string;
  name: string;
  state?: string;
}

export interface ArticleImage {
  url: string;
  alt: string;
  credit?: string | null;
  caption?: string | null;
}

/** Resumo de notícia usado em cards, feeds e rankings. */
export interface ArticleLite {
  id: string;
  slug: string;
  title: string;
  chapeu?: string | null;
  subtitle?: string | null;
  category: CategoryRef | null;
  city: CityRef | null;
  image: ArticleImage | null;
  publishedAt: string; // ISO 8601 (entrada no portal)
  originalPublishedAt?: string | null; // data editorial da fonte (PADRÃO §6)
  updatedAt?: string | null;
  readingTimeMin?: number | null;
}

/** Manchete principal (destaque editorial). */
export interface HeroArticle extends ArticleLite {
  subtitle?: string | null;
}

/** Atualização do Conexão Agora (AO VIVO). */
export interface LiveUpdate {
  id: string;
  imageUrl?: string | null;
  time: string; // ISO 8601
  title: string;
  description?: string | null;
  city?: CityRef | null;
  local?: string | null;
  category?: CategoryRef | null;
  url?: string | null;
  priority: "info" | "aviso" | "critico";
}

export interface CitySummary {
  slug: string;
  name: string;
  state: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
}

export interface ServiceItem {
  slug: string;
  name: string;
  description?: string | null;
  /** Nome do ícone lucide renderizado em ServiceCard. */
  icon: string;
  href: string;
}

export type VideoType =
  | "ao_vivo"
  | "reportagem"
  | "entrevista"
  | "explica"
  | "cobertura"
  | "programa"
  | "curto";

export interface VideoItem {
  id: string;
  title: string;
  description?: string | null;
  videoUrl: string;
  embedUrl?: string | null;
  thumbnailUrl?: string | null;
  durationSec?: number | null;
  type: VideoType;
  isLive?: boolean;
  publishedAt?: string | null;
  city?: CityRef | null;
}

export interface RankingItem {
  position: number;
  article: ArticleLite;
}

export interface EventSummary {
  id: string;
  name: string;
  description?: string | null;
  date: string; // ISO 8601 (data)
  timeStart?: string | null; // "HH:mm"
  timeEnd?: string | null;
  city: CityRef | null;
  local?: string | null;
  address?: string | null;
  category?: CategoryRef | null;
  imageUrl?: string | null;
  price?: string | null;
  url?: string | null;
  organizer?: string | null;
}

export interface TopicSummary {
  slug: string;
  name: string;
  description?: string | null;
  articleCount?: number | null;
}

export interface AuthorSummary {
  slug: string;
  name: string;
  photoUrl?: string | null;
  bio?: string | null;
}

/** Matéria completa — resposta de /api/v1/articles/{slug} (Fase 5 usa na página). */
export interface GalleryImage {
  url: string;
  alt?: string | null;
  credit?: string | null;
}

export interface ArticleDetail extends ArticleLite {
  content: string | null;
  summaryPoints: string[] | null;
  serviceInfo: Record<string, string> | null;
  latitude: string | null;
  longitude: string | null;
  fonte: string | null;
  originalUrl: string | null;
  author: AuthorSummary | null;
  topic: CategoryRef | null;
  tags: string[];
  viewsCount: number;
  seoMetaTitle: string | null;
  seoMetaDescription: string | null;
  /** Data editorial da fonte original — nunca substituída pela técnica (seção 32). */
  originalPublishedAt: string | null;
  galleryImages: GalleryImage[] | null;
}

export interface WeatherData {
  city: CityRef;
  temperatureC: number;
  condition: string;
  minC: number;
  maxC: number;
  observedAt: string; // ISO 8601
}

export interface SearchFilters {
  city?: string;
  category?: string;
  period?: "24h" | "7d" | "30d" | "all";
  contentType?: "noticia" | "video" | "evento" | "servico" | "emprego";
}

export interface SearchResults {
  query: string;
  articles: ArticleLite[];
  videos: VideoItem[];
  events: EventSummary[];
  total: number;
}

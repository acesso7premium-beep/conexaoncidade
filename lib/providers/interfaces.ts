import type { SearchFilters, SearchResults, WeatherData } from "@/lib/types/content";

/**
 * CONTRATOS DE FORNECEDORES (seção 53 do prompt mestre).
 * O portal NUNCA importa um fornecedor concreto nos componentes;
 * toda integração externa implementa uma destas interfaces e é
 * registrada em lib/providers/registry.ts.
 */

export interface StorageProvider {
  put(key: string, body: Buffer, contentType: string): Promise<{ key: string; url: string }>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

export interface EmailProvider {
  send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<void>;
}

export interface PushProvider {
  sendToUser(userId: string, notification: {
    title: string;
    body: string;
    data?: Record<string, string>;
  }): Promise<void>;
}

export interface WhatsAppProvider {
  send(phone: string, message: string): Promise<void>;
}

export interface WeatherProvider {
  current(citySlug: string): Promise<WeatherData | null>;
  forecast(citySlug: string, days: number): Promise<unknown[]>;
}

export interface SearchProvider {
  search(query: string, filters?: SearchFilters): Promise<SearchResults>;
  indexArticle(articleId: string): Promise<void>;
}

export interface AIProvider {
  /** Gera o "Em resumo" (3 a 5 pontos) — sempre com revisão humana. */
  summarize(content: string): Promise<string[]>;
  /** "Pergunte ao Conexão" — responde citando as matérias usadas. */
  answer(question: string): Promise<{
    answer: string;
    sources: { articleId: string; title: string; url: string }[];
  }>;
}

export interface VideoProvider {
  /** Resolve metadados (título, duração, thumbnail) de URL de vídeo. */
  resolve(url: string): Promise<{
    title?: string;
    durationSec?: number;
    thumbnailUrl?: string;
    embedUrl?: string;
  }>;
}

export interface ProviderMap {
  storage: StorageProvider;
  email: EmailProvider;
  push: PushProvider;
  whatsapp: WhatsAppProvider;
  weather: WeatherProvider;
  search: SearchProvider;
  ai: AIProvider;
  video: VideoProvider;
}

export type ProviderKey = keyof ProviderMap;

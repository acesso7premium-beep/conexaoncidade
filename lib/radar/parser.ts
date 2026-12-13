import { XMLParser } from "fast-xml-parser";
import { createHash } from "node:crypto";

/**
 * PARSER DE FEEDS (seção 37) — RSS 2.0 e Atom.
 * Funções puras e testáveis; HTML/API terão extratores próprios
 * em evolução posterior (hoje o cadastro exige feed).
 */

export interface FeedItem {
  title: string;
  url: string;
  excerpt?: string | null;
  imageUrl?: string | null;
  publishedAt?: Date | null;
}

export interface ParsedFeed {
  title: string;
  items: FeedItem[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (_name: string, jpath: string | object) => {
    const path = typeof jpath === "string" ? jpath : "";
    return ["rss.channel.item", "feed.entry"].includes(path);
  },
});

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'",
  "&nbsp;": " ", "&ndash;": "\u2013", "&mdash;": "\u2014", "&hellip;": "\u2026",
};

/** Decodifica entidades HTML (numéricas e nomeadas comuns) — sem dependências. */
function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, (m) => HTML_ENTITIES[m.toLowerCase()] ?? m);
}

/** Limpa texto de tag/entidade — exportado para os conectores municipais (G2). */
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = decodeEntities(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return text || null;
}

/** Normaliza o título para comparação de duplicidade (seção 39). */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Hash de conteúdo — identifica a mesma publicação entre verificações. */
export function contentHash(title: string, url: string): string {
  return createHash("sha256").update(`${normalizeTitle(title)}|${url.trim()}`).digest("hex");
}

/** Extrai o link (RSS <link> ou Atom <link href>). */
function extractLink(raw: unknown): string | null {
  if (typeof raw === "string") return raw.trim() || null;
  if (typeof raw === "object" && raw !== null) {
    const value = (raw as Record<string, unknown>)["@_href"];
    if (typeof value === "string") return value.trim() || null;
  }
  return null;
}

/** Extrai imagem do feed (enclosure RSS ou media:content). */
function extractImage(raw: unknown): string | null {
  if (typeof raw === "object" && raw !== null) {
    const record = raw as Record<string, unknown>;
    const direct = record.url ?? record["@_url"];
    if (typeof direct === "string" && direct.trim()) return direct.trim();
    const content = record["media:content"] ?? record["media:thumbnail"];
    if (content && typeof content === "object") {
      const url = (content as Record<string, unknown>)["@_url"];
      if (typeof url === "string" && url.trim()) return url.trim();
    }
  }
  return null;
}

/** Converte data de publicação (RFC822 do RSS ou ISO do Atom). */
function parseDate(raw: unknown): Date | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseRss(channel: Record<string, unknown>): ParsedFeed {
  const items = (channel.item ?? []) as Record<string, unknown>[];
  return {
    title: cleanText(channel.title) ?? "Feed",
    items: items
      .map((item): FeedItem | null => {
        const url = extractLink(item.link);
        const title = cleanText(item.title);
        if (!title || !url) return null;
        const imageUrl = extractImage(item.enclosure) ?? extractImage(item);
        return {
          title,
          url,
          excerpt: cleanText(item.description ?? item["content:encoded"]),
          imageUrl,
          publishedAt: parseDate(item.pubDate ?? item["dc:date"]),
        };
      })
      .filter((item): item is FeedItem => item !== null),
  };
}

function parseAtom(feed: Record<string, unknown>): ParsedFeed {
  const entries = (feed.entry ?? []) as Record<string, unknown>[];
  return {
    title: cleanText(feed.title) ?? "Feed",
    items: entries
      .map((entry): FeedItem | null => {
        const title = cleanText(entry.title);
        const url = extractLink(entry.link);
        if (!title || !url) return null;
        return {
          title,
          url,
          excerpt: cleanText(entry.summary ?? entry.content),
          imageUrl: null, // Atom não tem padrão universal de imagem
          publishedAt: parseDate(entry.published ?? entry.updated),
        };
      })
      .filter((item): item is FeedItem => item !== null),
  };
}

/** Detecta e converte RSS 2.0 ou Atom. Lança erro descritivo se não for feed. */
export function parseFeed(xml: string): ParsedFeed {
  let doc: unknown;
  try {
    doc = parser.parse(xml);
  } catch {
    throw new Error("Conteúdo não é um feed RSS/Atom reconhecido.");
  }
  const root = (doc ?? {}) as Record<string, unknown>;
  const rss = root.rss as Record<string, unknown> | undefined;
  if (rss?.channel) return parseRss(rss.channel as Record<string, unknown>);
  const atom = root.feed as Record<string, unknown> | undefined;
  if (atom) return parseAtom(atom);
  throw new Error("Conteúdo não é um feed RSS/Atom reconhecido.");
}

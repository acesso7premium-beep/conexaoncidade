import { parse } from "node-html-parser";

/**
 * EXTRAÇÃO DE URL (seção 18 do Notícias AI) — funções puras e testáveis.
 * Identifica título, data original, conteúdo principal, imagem hero,
 * OG e metadados de uma página capturada. NUNCA inventa informação
 * ausente: campo não encontrado fica null (seções 20/38).
 */

export interface ExtractedArticle {
  title: string | null;
  originalPublishedAt: string | null;
  contentHtml: string | null;
  excerpt: string | null;
  imageUrl: string | null;
  images: { url: string; alt?: string | null }[];
  siteName: string | null;
  author: string | null;
  description: string | null;
}

const MAX_BODY_BYTES = 2_000_000; // 2 MB — payload excessivo descartado

export function extractFromHtml(html: string, baseUrl: string): ExtractedArticle {
  if (html.length > MAX_BODY_BYTES) {
    throw new Error("Conteúdo da página muito grande (limite de segurança).");
  }

  const doc = parse(html);
  const base = new URL(baseUrl);

  const meta = (selector: string): string | null => {
    const el = doc.querySelector(`meta[property="${selector}"], meta[name="${selector}"]`);
    return el?.getAttribute("content")?.trim() || null;
  };

  const resolve = (url: string | null | undefined): string | null => {
    if (!url) return null;
    try {
      return new URL(url, base).toString();
    } catch {
      return null;
    }
  };

  // Título: og:title > h1 > <title> (nunca inferido)
  const ogTitle = meta("og:title");
  const h1 = doc.querySelector("h1")?.text.trim() || null;
  const titleTag = doc.querySelector("title")?.text.trim() || null;
  const title = ogTitle ?? h1 ?? titleTag;

  // Data original: article:published_time > og:published_time > time[datetime]
  const metaDate =
    meta("article:published_time") ?? meta("og:published_time") ?? meta("datePublished");
  const timeEl = doc.querySelector("time[datetime]")?.getAttribute("datetime") || null;
  const rawDate = metaDate ?? timeEl;
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const originalPublishedAt =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;

  // Conteúdo principal: <article> > [role=main] > corpo com <p>
  let main = doc.querySelector("article");
  if (!main) main = doc.querySelector("[role=main]");
  if (!main) main = doc.querySelector("main") ?? doc;

  const paragraphs = main.querySelectorAll("p").map((p) => p.text.trim()).filter(Boolean);

  // <p>/<h2>/<blockquote>/<ul> preservados — listas nunca são removidas (seção 40)
  const blocks = main
    .querySelectorAll("h1, h2, p, blockquote, ul, ol")
    .map((el) => {
      const tag = el.tagName.toLowerCase();
      if (tag === "p") {
        const text = el.text.trim();
        return text ? `<p>${escapeHtml(text)}</p>` : "";
      }
      if (tag === "h2") {
        const text = el.text.trim();
        return text ? `<h2>${escapeHtml(text)}</h2>` : "";
      }
      if (tag === "blockquote") {
        const text = el.text.trim();
        return text ? `<blockquote>${escapeHtml(text)}</blockquote>` : "";
      }
      if (tag === "ul" || tag === "ol") {
        const items = el.querySelectorAll("li").map((li) => li.text.trim()).filter(Boolean);
        if (items.length === 0) return "";
        return `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
      }
      return "";
    })
    .filter(Boolean);

  const contentHtml = blocks.length > 0 ? blocks.join("") : null;

  // Imagens: og:image > twitter:image > primeira <img> do conteúdo
  const ogImage = resolve(meta("og:image") ?? meta("twitter:image"));
  const contentImages = main
    .querySelectorAll("img")
    .map((img) => resolve(img.getAttribute("src")))
    .filter((url): url is string => Boolean(url))
    .slice(0, 12);
  const imageUrl = ogImage ?? contentImages[0] ?? null;

  return {
    title,
    originalPublishedAt,
    contentHtml,
    excerpt: meta("og:description") ?? meta("description") ?? paragraphs[0]?.slice(0, 300) ?? null,
    imageUrl,
    images: contentImages.map((url) => ({ url })),
    siteName: meta("og:site_name"),
    author: meta("author") ?? meta("article:author"),
    description: meta("og:description") ?? meta("description"),
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

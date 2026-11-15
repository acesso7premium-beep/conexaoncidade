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
  images: { url: string; alt: string | null; credit: string | null }[];
  heroCredit: string | null;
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

  // Conteúdo principal: candidatos pontuados por densidade de parágrafos.
  // Temas como JNews colocam <article> em cards de "relacionadas" antes da
  // matéria — o primeiro <article> não é confiável (PADRÃO: fidelidade à fonte).
  const candidates = [
    "article",
    "main",
    "[role=main]",
    "div.entry-content",
    "div.post-content",
    "div.content-inner",
    ".jeg_inner_content",
    ".td-post-content",
    ".post-entry",
  ];
  let main: ReturnType<typeof doc.querySelector> = null;
  let bestScore = -1;
  for (const selector of candidates) {
    const el = doc.querySelector(selector);
    if (!el) continue;
    const score = el.querySelectorAll("p").length * 10 + el.querySelectorAll("h2").length * 5;
    if (score > bestScore) {
      bestScore = score;
      main = el;
    }
  }
  // Fallback 1: nenhum container confiável; Fallback 2: a página inteira tem
  // MUITO mais parágrafos que o melhor candidato (temas com conteúdo fora
  // do container padrão — truncar viola o PADRÃO §7/§8).
  const docScore = doc.querySelectorAll("p").length * 10 + doc.querySelectorAll("h2").length * 5;
  if (!main || bestScore <= 0 || docScore > bestScore * 2) main = doc;
  // Navegação, cabeçalho e rodapé nunca entram no conteúdo (modo página inteira)
  const excludedNodes = new Set(doc.querySelectorAll("nav *, footer *, header *"));

  const paragraphs = main.querySelectorAll("p").map((p) => p.text.trim()).filter(Boolean);

  // <p>/<h2>/<blockquote>/<ul> preservados — listas nunca são removidas (seção 40)
  const blockSelector =
    main === doc ? "h2, p, blockquote" : "h2, p, blockquote, ul, ol";
  const blocks = main
    .querySelectorAll(blockSelector)
    .filter((el) => !excludedNodes.has(el))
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
  // Imagens da matéria: prioriza mídia WordPress (wp-content/uploads)
  // quando o container é a página inteira (evita logos/banners do site).
  const allImgs = doc.querySelectorAll("img");
  const isSiteAsset = (raw: string) => /logo|favicon|icon\.|banner|selo|empty|placeholder|jeg-|dummy|bfi_thumb|bras(o|ao)|preloader|cidadao|acesso-rapido|selo-/i.test(raw);
  const mediaImgs = allImgs.filter((img) => {
    const raw = img.getAttribute("src") ?? img.getAttribute("data-src") ?? "";
    const uploads = raw.includes("wp-content/uploads") || raw.includes("/uploads/");
    return uploads && !isSiteAsset(raw);
  });
  // Fotos reais de notícia são recentes (2020+); assets genéricos dos sites
  // municipais ficam em pastas antigas (ex.: /uploads/2019/).
  const isOldAsset = (raw: string) => /\/uploads\/20(0\d|1[0-9])\//.test(raw);
  const recentImgs = mediaImgs.filter((img) => {
    const raw = img.getAttribute("src") ?? img.getAttribute("data-src") ?? "";
    return !isOldAsset(raw);
  });
  // sem fotos recentes, mantém as disponíveis (fidelidade > ausência)
  const chosenImgs = recentImgs.length > 0 ? recentImgs : mediaImgs;
  const imageSource =
    chosenImgs.length > 0
      ? chosenImgs
      : allImgs.filter((img) => {
          const raw = img.getAttribute("src") ?? img.getAttribute("data-src") ?? "";
          return !isSiteAsset(raw) && !isOldAsset(raw);
        });
  const contentImages = imageSource
    .map((img) => {
      const src = resolve(
        img.getAttribute("src") ??
          img.getAttribute("data-src") ??
          img.getAttribute("data-lazy-src")
      );
      if (!src) return null;
      const alt = img.getAttribute("alt")?.trim() || null;
      // Crédito: legenda explícita (figcaption/wp-caption-text) quando existir
      const fig = img.parentNode?.querySelector("figcaption");
      const caption =
        fig?.text.trim() ||
        img.closest("figure")?.querySelector("figcaption, .wp-caption-text")?.text.trim() ||
        null;
      return { url: src, alt, credit: caption };
    })
    .filter((img): img is { url: string; alt: string | null; credit: string | null } =>
      img !== null
    )
    .slice(0, 12);
  const cleanOg = ogImage && !isSiteAsset(ogImage) ? ogImage : null;
  const imageUrl = cleanOg ?? contentImages[0]?.url ?? null;
  const heroCredit = contentImages[0]?.credit ?? null;
  // A imagem principal (og:image) SEMPRE faz parte da lista — mesmo quando o
  // tema guarda as demais fora do container de conteúdo (JNews).
  const images =
    contentImages.length > 0
      ? contentImages
      : cleanOg
        ? [{ url: cleanOg, alt: null, credit: null }]
        : [];

  return {
    title,
    originalPublishedAt,
    contentHtml,
    excerpt: meta("og:description") ?? meta("description") ?? paragraphs[0]?.slice(0, 300) ?? null,
    imageUrl,
    images,
    heroCredit,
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

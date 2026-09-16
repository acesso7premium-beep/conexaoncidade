import { queryArticles } from "@/lib/data/articles";
import { siteConfig } from "@/lib/config";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** RSS 2.0 — últimas notícias publicadas (seção 48). */
export async function GET() {
  const result = await queryArticles({ page: 1, limit: 50 });

  const items = result.items
    .map((article) => {
      const link = `${siteConfig.url}/noticia/${article.slug}`;
      return [
        "<item>",
        `<title>${escapeXml(article.title)}</title>`,
        `<link>${link}</link>`,
        `<guid isPermaLink="true">${link}</guid>`,
        `<pubDate>${new Date(article.publishedAt).toUTCString()}</pubDate>`,
        article.subtitle ? `<description>${escapeXml(article.subtitle)}</description>` : "",
        "</item>",
      ].join("");
    })
    .join("");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${escapeXml(siteConfig.name)}</title>`,
    `<link>${siteConfig.url}</link>`,
    `<description>${escapeXml(siteConfig.description)}</description>`,
    `<language>pt-BR</language>`,
    `<atom:link href="${siteConfig.url}/rss.xml" rel="self" type="application/rss+xml" />`,
    items,
    "</channel>",
    "</rss>",
  ].join("");

  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}

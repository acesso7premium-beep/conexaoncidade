import { gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { siteConfig } from "@/lib/config";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * News Sitemap (seção 48) — últimas 1000 notícias publicadas.
 * Requer publicação nos últimos 2 dias por política do Google News.
 */
export async function GET() {
  const db = getDb();

  let urls: string[] = [];
  if (db) {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const rows = await db
      .select({
        slug: articles.slug,
        publishedAt: articles.publishedAt,
        updatedAt: articles.updatedAt,
      })
      .from(articles)
      .where(gte(articles.publishedAt, twoDaysAgo))
      .limit(1000);

    urls = rows
      .filter((row) => row.publishedAt)
      .map((row) => {
        const date = (row.publishedAt ?? row.updatedAt).toISOString().slice(0, 10);
        return [
          "<url>",
          `<loc>${siteConfig.url}/noticia/${row.slug}</loc>`,
          "<news:news>",
          "<news:publication>",
          `<news:name>${escapeXml(siteConfig.name)}</news:name>`,
          `<news:language>pt-BR</news:language>`,
          "</news:publication>",
          `<news:publication_date>${date}</news:publication_date>`,
          "</news:news>",
          "</url>",
        ].join("");
      });
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...urls,
    "</urlset>",
  ].join("");

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

// Sempre dinâmico: o conteúdo muda a cada publicação.
export const dynamic = "force-dynamic";

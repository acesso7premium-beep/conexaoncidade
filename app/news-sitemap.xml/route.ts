import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { articles } from "@/lib/db/schema/editorial";
import { siteConfig } from "@/lib/config";

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** Monta o bloco <url> de uma notícia — puro, testável sem banco. */
export function newsSitemapUrlXml(row: {
  slug: string;
  title: string;
  publishedAt: Date;
  updatedAt: Date | null;
}): string {
  const date = row.publishedAt.toISOString().slice(0, 10);
  return [
    "<url>",
    `<loc>${siteConfig.url}/noticia/${row.slug}</loc>`,
    "<news:news>",
    "<news:publication>",
    `<news:name>${escapeXml(siteConfig.name)}</news:name>`,
    `<news:language>pt-BR</news:language>`,
    "</news:publication>",
    `<news:publication_date>${date}</news:publication_date>`,
    // Obrigatório na política do Google News — título real da notícia
    // (escapado para XML; nunca inventado) (S-021.4).
    `<news:title>${escapeXml(row.title)}</news:title>`,
    "</news:news>",
    "</url>",
  ].join("");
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
        title: articles.title,
        publishedAt: articles.publishedAt,
        updatedAt: articles.updatedAt,
      })
      .from(articles)
      // Só notícias efetivamente publicadas nos últimos 2 dias (política
      // do Google News) — mais recentes primeiro (S-021.4 + elegibilidade).
      .where(and(articleVisibilitySql(new Date().toISOString()), gte(articles.publishedAt, twoDaysAgo)))
      .orderBy(desc(articles.publishedAt))
      .limit(1000);

    urls = rows
      .filter((row): row is typeof row & { publishedAt: Date } => row.publishedAt !== null)
      .map((row) => newsSitemapUrlXml(row));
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

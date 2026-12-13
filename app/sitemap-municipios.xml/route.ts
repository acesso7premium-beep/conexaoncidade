import { getDb } from "@/lib/db";
import { cities } from "@/lib/db/schema/taxonomy";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * PRT 011 FASE F — ÍNDICE DE SITEMAPS MUNICIPAIS.
 * Um arquivo por município real (sem páginas vazias para gerar volume);
 * apenas cidades com conteúdo elegível aparecem.
 */
export async function GET() {
  const db = getDb();
  const rows = db ? await db.query.cities.findMany({ orderBy: [cities.name] }) : [];
  const base = siteConfig.url;

  const urls = rows
    .map((c) => `${base}/sitemap-municipal/${c.slug}.xml`)
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .split("\n")
      .filter(Boolean)
      .map((u) => `  <sitemap><loc>${u}</loc></sitemap>`)
      .join("\n")}\n</sitemapindex>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
}

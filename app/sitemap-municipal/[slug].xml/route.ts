import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * PRT 011 FASE F — SITEMAP MUNICIPAL (/sitemap-municipal/[slug].xml).
 * Apenas conteúdo público e elegível do município (regra de visibilidade
 * PRT 009: publicada/atualizada sempre; republicada/restaurada na janela).
 * lastmod real; sem URLs privadas; município sem conteúdo = 404 (nada
 * de páginas territoriais vazias para volume de indexação).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const db = getDb();
  if (!db) return new Response("banco indisponível", { status: 503 });

  const city = await db.query.cities.findFirst({ where: eq(cities.slug, slug) });
  if (!city) return new Response("município não encontrado", { status: 404 });

  const rows = await db.query.articles.findMany({
    where: and(
      eq(articles.cityId, city.id),
      articleVisibilitySql(new Date().toISOString())
    ),
    orderBy: [articles.publishedAt],
    columns: { slug: true, publishedAt: true, updatedAt: true },
  });
  if (rows.length === 0) return new Response("sem conteúdo elegível", { status: 404 });

  const base = siteConfig.url;
  const urls = [
    `${base}/${city.slug}`,
    ...rows.map(
      (a) =>
        `  <url><loc>${base}/noticia/${a.slug}</loc><lastmod>${(
          a.updatedAt ?? a.publishedAt ?? new Date()
        ).toISOString()}</lastmod></url>`
    ),
  ].join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
}

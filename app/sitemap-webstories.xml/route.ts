import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { webstories } from "@/lib/db/schema/media";
import { siteConfig } from "@/lib/config";

/** SITEMAP DE WEB STORIES (seção 11) — apenas stories publicadas. */
export const revalidate = 300;

export async function GET() {
  const db = getDb();
  const stories = db
    ? await db.query.webstories.findMany({
        where: eq(webstories.status, "publicada"),
        orderBy: [asc(webstories.createdAt)],
      })
    : [];

  const urls = stories
    .map(
      (story) => `  <url>
    <loc>${siteConfig.url}/webstories/${story.slug}</loc>
    <lastmod>${(story.publishedAt ?? story.createdAt).toISOString()}</lastmod>
    <changefreq>weekly</changefreq>
  </url>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { cities, serviceItems } from "@/lib/config";
import { siteConfig } from "@/lib/config";

/**
 * Sitemap — rotas estáticas atuais.
 * News Sitemap, Image Sitemap e Video Sitemap entram na Fase 3
 * (ver docs/SEO.md), junto com as URLs dinâmicas de notícias.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url;
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  // Notícias publicadas + traduções EN/ES com hreflang (seções 11/59)
  const db = getDb();
  if (db) {
    const published = await db.query.articles.findMany({
      where: eq(articles.status, "publicada"),
      orderBy: [articles.publishedAt],
    });
    for (const article of published) {
      const translations = await db.query.articleTranslations.findMany({
        where: eq(articleTranslations.articleId, article.id),
      });
      const en = translations.find((t) => t.language === "en" && t.status === "publicada");
      const es = translations.find((t) => t.language === "es" && t.status === "publicada");
      entries.push({
        url: `${base}/noticia/${article.slug}`,
        lastModified: article.updatedAt ?? article.publishedAt ?? lastModified,
        changeFrequency: "weekly" as const,
        priority: 0.6,
        alternates: {
          languages: {
            "pt-BR": `${base}/noticia/${article.slug}`,
            ...(en ? { en: `${base}/en/news/${en.slug}` } : {}),
            ...(es ? { es: `${base}/es/noticia/${es.slug}` } : {}),
          },
        },
      });
      if (en) {
        entries.push({
          url: `${base}/en/news/${en.slug}`,
          lastModified: en.updatedAt ?? lastModified,
          changeFrequency: "weekly" as const,
          priority: 0.5,
        });
      }
      if (es) {
        entries.push({
          url: `${base}/es/noticia/${es.slug}`,
          lastModified: es.updatedAt ?? lastModified,
          changeFrequency: "weekly" as const,
          priority: 0.5,
        });
      }
    }
  }

  const staticRoutes = [
    "",
    "/ultimas",
    "/agora",
    "/tv",
    "/explica",
    "/agenda",
    "/empregos",
    "/servicos",
    "/busca",
    "/cidades",
    "/regiao",
  ];

  entries.push(
    ...staticRoutes.map((route) => ({
      url: `${base}${route}`,
      lastModified,
      changeFrequency: (route === "" ? "hourly" : "daily") as "hourly" | "daily",
      priority: route === "" ? 1 : 0.6,
    }))
  );

  for (const city of cities) {
    entries.push({
      url: `${base}/${city.slug}`,
      lastModified,
      changeFrequency: "daily",
      priority: 0.7,
    });
  }

  for (const service of serviceItems) {
    entries.push({
      url: `${base}${service.href}`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.5,
    });
  }

  return entries;
}

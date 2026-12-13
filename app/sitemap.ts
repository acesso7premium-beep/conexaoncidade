import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { cities, serviceItems, siteConfig } from "@/lib/config";
import { getActiveCategories } from "@/lib/data/categories";

/**
 * Sitemap — notícias publicadas + traduções efetivamente publicadas
 * (com hreflang) + editorias ativas + cidades + serviços + rotas estáticas.
 * Sem N+1: 2 consultas no total (artigos publicados + traduções publicadas).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url;
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  const db = getDb();
  if (db) {
    const published = await db.query.articles.findMany({
      where: articleVisibilitySql(new Date().toISOString()),
      orderBy: [articles.publishedAt],
      columns: { id: true, slug: true, publishedAt: true, updatedAt: true },
    });
    // Todas as traduções publicadas em UMA consulta — o mapa abaixo só é
    // consultado para artigos publicados (tradução órfã nunca entra).
    const translations = await db.query.articleTranslations.findMany({
      where: eq(articleTranslations.status, "publicada"),
      columns: { articleId: true, language: true, slug: true, updatedAt: true },
    });

    const byArticle = new Map<
      string,
      { en?: { slug: string; updatedAt: Date | null }; es?: { slug: string; updatedAt: Date | null } }
    >();
    for (const translation of translations) {
      const current = byArticle.get(translation.articleId) ?? {};
      if (translation.language === "en" || translation.language === "es") {
        current[translation.language] = {
          slug: translation.slug,
          updatedAt: translation.updatedAt,
        };
      }
      byArticle.set(translation.articleId, current);
    }

    for (const article of published) {
      const t = byArticle.get(article.id);
      const en = t?.en;
      const es = t?.es;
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
    "/webstories",
  ];

  entries.push(
    ...staticRoutes.map((route) => ({
      url: `${base}${route}`,
      lastModified,
      changeFrequency: (route === "" ? "hourly" : "daily") as "hourly" | "daily",
      priority: route === "" ? 1 : 0.6,
    }))
  );

  // Editorias ativas — mesma fonte da página /categoria/[slug]
  // (banco isActive=true com fallback de configuração) (S-021.5).
  const categories = await getActiveCategories();
  for (const category of categories) {
    entries.push({
      url: `${base}/categoria/${category.slug}`,
      lastModified,
      changeFrequency: "daily" as const,
      priority: 0.6,
    });
  }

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

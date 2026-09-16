import type { MetadataRoute } from "next";
import { cities, serviceItems } from "@/lib/config";
import { siteConfig } from "@/lib/config";

/**
 * Sitemap — rotas estáticas atuais.
 * News Sitemap, Image Sitemap e Video Sitemap entram na Fase 3
 * (ver docs/SEO.md), junto com as URLs dinâmicas de notícias.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig.url;
  const lastModified = new Date();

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

  const entries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${base}${route}`,
    lastModified,
    changeFrequency: route === "" ? "hourly" : "daily",
    priority: route === "" ? 1 : 0.6,
  }));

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

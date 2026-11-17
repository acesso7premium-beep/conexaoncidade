import { MetadataRoute } from "next";
import { siteConfig } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Higiene de índice (S-021.6) — superfícies administrativas,
      // autenticação, APIs e o endpoint de rastreio de cliques de anúncio.
      // NOTA: robots NÃO é mecanismo de segurança — a proteção real dessas
      // rotas continua sendo autenticação/autorização no servidor.
      disallow: ["/redacao/", "/conta/", "/api/", "/ads/click/"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}

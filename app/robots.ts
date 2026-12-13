import { MetadataRoute } from "next";
import { siteConfig } from "@/lib/config";

/**
 * PRT 011 FASE D — ROBOTS COM POLÍTICA DE BOTS DE IA (aprovada pelo
 * proprietário via env `BOTS_AI_POLICY=approved`; padrão = comportamento
 * atual, nada muda sem a decisão registrada).
 *
 * Política proposta (documentada em 08-POLITICA-BOTS.md):
 *   Permitir (busca/descoberta pública): Googlebot, Googlebot-News, Bingbot,
 *     OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot, Applebot.
 *   Bloquear (treinamento/raspagem ampla): GPTBot, ClaudeBot,
 *     Google-Extended, CCBot.
 * Robots NÃO é mecanismo de segurança — áreas privadas seguem protegidas
 * por autenticação no servidor, independentemente de crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  const aiApproved = process.env.BOTS_AI_POLICY === "approved";

  const rules: MetadataRoute.Robots["rules"] = [
    {
      userAgent: "*",
      allow: "/",
      // Higiene de índice (S-021.6) — superfícies administrativas,
      // autenticação, APIs e o endpoint de rastreio de cliques de anúncio.
      disallow: ["/redacao/", "/conta/", "/api/", "/ads/click/"],
    },
  ];

  if (aiApproved) {
    // Busca/descoberta de conteúdo público permitida para estes agentes.
    rules.push({ userAgent: ["Googlebot", "Googlebot-News", "Bingbot"], allow: "/" });
    rules.push({
      userAgent: [
        "OAI-SearchBot",
        "ChatGPT-User",
        "PerplexityBot",
        "Claude-SearchBot",
        "Applebot",
      ],
      allow: "/",
      disallow: ["/redacao/", "/conta/", "/api/", "/ads/click/"],
    });
    // Treinamento/raspagem ampla bloqueada (política do proprietário).
    rules.push({ userAgent: ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"], disallow: "/" });
  }

  return {
    rules,
    sitemap: [
      `${siteConfig.url}/sitemap.xml`,
      `${siteConfig.url}/sitemap-municipios.xml`,
    ],
  };
}

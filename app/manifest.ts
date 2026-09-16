import type { MetadataRoute } from "next";

/**
 * Manifest PWA (seção 58) — instalação básica; cache e push entram
 * na Fase 13, sem nunca servir notícia antiga como atual (stale-while-
 * revalidate com indicação explícita).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Conexão na Cidade",
    short_name: "Conexão",
    description:
      "Seu portal de notícias da região metropolitana. Informação de qualidade, 24 horas por dia.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#f97316",
    lang: "pt-BR",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}

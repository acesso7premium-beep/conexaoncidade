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
    theme_color: "#FFC20A",
    lang: "pt-BR",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/brand/favicon/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/favicon/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}

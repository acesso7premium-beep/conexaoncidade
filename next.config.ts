import type { NextConfig } from "next";

/**
 * Headers de segurança (seção 61).
 * CSP moderada nesta fase (Next injeta scripts inline de bootstrap);
 * CSP estrita com nonce entra junto com autenticação (Fase 10).
 */
const isDev = process.env.NODE_ENV === "development";

const csp = [
  "default-src 'self'",
  // Next.js injeta scripts inline de bootstrap — nonce estrito na Fase 10.
  "script-src 'self' 'unsafe-inline' https://vlibras.gov.br https://cdn.jsdelivr.net" + (isDev ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  // HMR do Next em desenvolvimento
  "connect-src 'self' https://vlibras.gov.br" + (isDev ? " ws: wss:" : ""),
  // Conexão TV — embeds autorizados (YouTube) + mapa da notícia (OSM)
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.openstreetmap.org https://vlibras.gov.br",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Fonte oficial da Prefeitura de Cotia (feed RSS) — otimização real
      { protocol: "https", hostname: "cotia.sp.gov.br" },
      { protocol: "https", hostname: "www.cotia.sp.gov.br" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

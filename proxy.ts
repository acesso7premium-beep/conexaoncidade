import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { resolveTenantByHost } from "@/lib/network/resolve-tenant";
import { multitenantEnabled, tenantHeadersFromResolution } from "@/lib/network/proxy-tenant";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { webstories } from "@/lib/db/schema/media";
import { cities, categories } from "@/lib/db/schema/taxonomy";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { siteConfig } from "@/lib/config";

/**
 * Proxy (substituto do middleware no Next 16) — checagens ANTES do stream.
 *
 * Com Cache Components toda rota dinâmica streama um shell estático primeiro,
 * então `notFound()` dentro da página renderiza a UI de 404 mas com status
 * 200 (soft-404). Aqui a existência é verificada antes de o stream começar e
 * o status 404 real é devolvido — essencial para SEO na migração de acervo
 * (link rot) e para o Google não marcar soft-404s.
 *
 * TODO (Fase 17 — migração do acervo): resolver a tabela `redirects` AQUI,
 * antes das checagens de existência, devolvendo 301 para as URLs antigas.
 */

/** Segmentos de primeiro nível com rota própria (público, redação, assets). */
const KNOWN_FIRST_SEGMENTS = new Set([
  "_next",
  "acessibilidade",
  "ads",
  "ads.txt",
  "brand",
  "agenda",
  "agora",
  "anuncie",
  "api",
  "autor",
  "busca",
  "campanhas",
  "categoria",
  "cidades",
  "conexoes",
  "conta",
  "contato",
  "empregos",
  "expediente",
  "explica",
  "webstories",
  "favicon.ico",
  "icon.svg",
  "login",
  "manifest.webmanifest",
  "icon.png",
  "minha-conexao",
  "news-sitemap.xml",
  "newsletter",
  "noticia",
  "perto",
  "photos",
  "politica-de-privacidade",
  "r",
  "redacao",
  "regiao",
  "robots.txt",
  "rss.xml",
  "rede-de-noticias",
  "servicos",
  "sitemap.xml",
  "sitemap-webstories.xml",
  "sitemap-municipios.xml",
  "sitemap-municipal",
  "llms.txt",
  "sobre",
  "tema",
  "tempo",
  "termos-de-uso",
  "tv",
  "ultimas",
  "volta-as-aulas",
  "publicidade",
]);

/** 404 mínima (Resposta direta do proxy — fora dos layouts, CSS inline). */
function notFoundResponse(): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>Página não encontrada | Conexão na Cidade</title>
<style>
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#fffdf5;color:#000000;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
  main{max-width:32rem;text-align:center}
  .code{font-size:4rem;font-weight:800;color:#FFC20A;line-height:1;margin:0;text-shadow:1px 1px 0 #000}
  h1{font-size:1.5rem;margin:12px 0 8px}
  p{color:#3f3f3f;font-size:.9rem;line-height:1.5}
  a{display:inline-block;margin-top:12px;background:#FFC20A;color:#000;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;font-size:.9rem}
</style>
</head>
<body>
<main>
  <p class="code">404</p>
  <h1>Página não encontrada</h1>
  <p>O conteúdo pode ter mudado de endereço durante a renovação do portal.
     Use a busca ou volte para a página inicial.</p>
  <a href="/">Voltar para a página inicial</a>
</main>
</body>
</html>`;
  return new NextResponse(html, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      // 404 nunca pode ser cacheado: se a rota voltar a existir
      // (ou for criada), o navegador precisa revalidar — sem isso,
      // uma aba antiga segue mostrando "página não encontrada".
      "cache-control": "no-store",
    },
  });
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return NextResponse.next();

  const db = getDb();


  // /noticia/<slug> — notícia publicada precisa existir.
  if (segments[0] === "noticia") {
    const slug = segments[1];
    if (!slug) return notFoundResponse();
    if (db) {
      const found = await db.query.articles.findFirst({
        where: and(eq(articles.slug, slug), eq(articles.status, "publicada")),
        columns: { id: true },
      });
      if (!found) return notFoundResponse();
    }
    return NextResponse.next();
  }

  // /en/news/<slug> e /es/noticia/<slug> — tradução publicada precisa
  // existir (e a matéria-mãe continuar existindo). Sem isso o notFound()
  // interno viraria soft-404 (status 200) por causa dos Cache Components.
  if (
    (segments[0] === "en" && segments[1] === "news") ||
    (segments[0] === "es" && segments[1] === "noticia")
  ) {
    const slug = segments[2];
    if (!slug) return notFoundResponse();
    if (db) {
      const row = await db.query.articleTranslations.findFirst({
        where: and(
          eq(articleTranslations.language, segments[0]),
          eq(articleTranslations.slug, slug),
          eq(articleTranslations.status, "publicada")
        ),
        columns: { articleId: true },
      });
      if (!row) return notFoundResponse();
      const parent = await db.query.articles.findFirst({
        where: eq(articles.id, row.articleId),
        columns: { id: true },
      });
      if (!parent) return notFoundResponse();
    }
    return NextResponse.next();
  }

  // /webstories — índice (sem slug) é página real; story publicada precisa
  // existir (mesmo motivo do notFound → soft-404 nos Cache Components).
  if (segments[0] === "webstories") {
    const slug = segments[1];
    if (!slug) return NextResponse.next();
    if (db) {
      const story = await db.query.webstories.findFirst({
        where: and(eq(webstories.slug, slug), eq(webstories.status, "publicada")),
        columns: { id: true },
      });
      if (!story) return notFoundResponse();
    }
    return NextResponse.next();
  }

  // /en e /es sozinhos NÃO existem na arquitetura deste portal (os idiomas
  // existem somente para notícias: /en/news/<slug> e /es/noticia/<slug>,
  // tratadas acima). Sem esta guarda o Next cairia na rota [cidade]
  // ("en"/"es" como cidade) e o notFound() interno viraria soft-404 200
  // por causa dos Cache Components (S-021.2). Resposta 404 real, sempre —
  // nunca HTTP 200 com conteúdo de erro.
  if (segments.length === 1 && (segments[0] === "en" || segments[0] === "es")) {
    return notFoundResponse();
  }

  // PRT 011 — IndexNow: o proxy responde /<chave>.txt DIRETAMENTE com a
  // chave em text/plain (protocolo exige o corpo = chave; sem layout dos
  // Cache Components). Qualquer outro .txt na raiz = 404 REAL no proxy.
  if (segments.length === 1 && segments[0].endsWith(".txt") && !KNOWN_FIRST_SEGMENTS.has(segments[0])) {
    const key = process.env.INDEXNOW_KEY;
    if (key && segments[0] === `${key}.txt`) {
      return new Response(key, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return notFoundResponse();
  }

  // PRT 012 — Volta às Aulas: cidade deve existir (404 real; o notFound()
  // interno viraria soft-404 200 pelos Cache Components).
  if (segments.length === 2 && segments[0] === "volta-as-aulas") {
    if (!db) return notFoundResponse();
    const city = await db.query.cities.findFirst({
      where: eq(cities.slug, segments[1]),
      columns: { id: true },
    });
    if (!city) return notFoundResponse();
    return NextResponse.next();
  }

  // PRT 011 — sitemaps municipais: o proxy responde o XML DIRETO (rotas
  // dinâmicas aninhadas recebem o shell dos Cache Components neste fork —
  // resposta crua aqui preserva XML válido e 404 real).
  if (segments.length === 2 && segments[0] === "sitemap-municipal") {
    const file = segments[1];
    const slug = file.endsWith(".xml") ? file.slice(0, -4) : "";
    if (!slug || !db) return notFoundResponse();
    const city = await db.query.cities.findFirst({
      where: eq(cities.slug, slug),
      columns: { id: true },
    });
    if (!city) return notFoundResponse();
    const rows = await db.query.articles.findMany({
      where: and(eq(articles.cityId, city.id), articleVisibilitySql(new Date().toISOString())),
      orderBy: [articles.publishedAt],
      columns: { slug: true, publishedAt: true, updatedAt: true },
    });
    if (rows.length === 0) return notFoundResponse();
    const base = siteConfig.url;
    const urls = [
      `${base}/${slug}`,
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

  // /<cidade> — qualquer segmento único desconhecido deve ser cidade real.
  if (segments.length === 1 && !KNOWN_FIRST_SEGMENTS.has(segments[0])) {
    if (db) {
      const city = await db.query.cities.findFirst({
        where: eq(cities.slug, segments[0]),
        columns: { id: true },
      });
      if (!city) return notFoundResponse();
    }
    return NextResponse.next();
  }

  // /<cidade>/<editoria> — rota real do Next ([cidade]/[categoria], Fase 6),
  // mas só quando cidade E categoria existem (fail-closed preservado).
  // Corrige pareamento quebrado pré-existente: esta regra genérica 404
  // matava links internos válidos como /cotia/saude (achado da PRT 021.1).
  if (segments.length === 2 && !KNOWN_FIRST_SEGMENTS.has(segments[0])) {
    if (db) {
      const [city, category] = await Promise.all([
        db.query.cities.findFirst({
          where: eq(cities.slug, segments[0]),
          columns: { id: true },
        }),
        db.query.categories.findFirst({
          where: eq(categories.slug, segments[1]),
          columns: { id: true },
        }),
      ]);
      if (city && category) return NextResponse.next();
    }
    return notFoundResponse();
  }

  // /algo/outra-coisa sem prefixo conhecido — nenhuma rota corresponde.
  if (segments.length >= 2 && !KNOWN_FIRST_SEGMENTS.has(segments[0])) {
    return notFoundResponse();
  }

  // PRT 005 · INCREMENTO 1 — resolução de tenant por Host (flag-gated),
  // aplicada SOMENTE na resposta final (nunca antes das checagens de 404 —
  // isso preserva o comportamento de SEO: soft-404s continuam 404 reais).
  if (multitenantEnabled() && db) {
    const resolution = await resolveTenantByHost(request.headers.get("host"));
    const headers = tenantHeadersFromResolution(resolution);
    if (headers) {
      const next = NextResponse.next();
      for (const [k, v] of Object.entries(headers)) next.headers.set(k, v as string);
      return next;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Páginas apenas — assets estáticos, uploads e APIs seguem o fluxo normal.
    "/((?!_next/static|_next/image|uploads|api/).*)",
  ],
};

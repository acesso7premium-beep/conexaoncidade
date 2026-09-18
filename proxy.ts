import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";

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
  "agenda",
  "agora",
  "anuncie",
  "api",
  "autor",
  "busca",
  "categoria",
  "cidades",
  "conexoes",
  "conta",
  "contato",
  "empregos",
  "expediente",
  "explica",
  "favicon.ico",
  "icon.svg",
  "login",
  "minha-conexao",
  "news-sitemap.xml",
  "newsletter",
  "noticia",
  "politica-de-privacidade",
  "redacao",
  "regiao",
  "robots.txt",
  "rss.xml",
  "servicos",
  "sitemap.xml",
  "sobre",
  "tema",
  "tempo",
  "termos-de-uso",
  "tv",
  "ultimas",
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
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#10254e;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
  main{max-width:32rem;text-align:center}
  .code{font-size:4rem;font-weight:800;color:#f97316;line-height:1;margin:0}
  h1{font-size:1.5rem;margin:12px 0 8px}
  p{color:#475569;font-size:.9rem;line-height:1.5}
  a{display:inline-block;margin-top:12px;background:#f97316;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;font-size:.9rem}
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

  // /algo/outra-coisa sem prefixo conhecido — nenhuma rota corresponde.
  if (segments.length >= 2 && !KNOWN_FIRST_SEGMENTS.has(segments[0])) {
    return notFoundResponse();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Páginas apenas — assets estáticos, uploads e APIs seguem o fluxo normal.
    "/((?!_next/static|_next/image|uploads|api/).*)",
  ],
};

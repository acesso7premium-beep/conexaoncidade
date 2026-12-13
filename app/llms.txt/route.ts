import { count, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * PRT 011 FASE D — llms.txt EXPERIMENTAL (opcional, documentado, sem
 * promessa de eficácia). Somente rotas públicas e fatos do portal —
 * nenhum conteúdo restrito, nenhuma marcação de IA obrigatória.
 */
export async function GET() {
  const db = getDb();
  const countRow = db
    ? await db
        .select({ n: count() })
        .from(articles)
        .where(sql`${articles.status} IN ('publicada','atualizada','republicada','restaurada')`)
    : [];
  const publicCount = countRow[0]?.n ?? 0;

  const base = siteConfig.url;
  const text = `# llms.txt — Conexão na Cidade (experimental)
# Portal jornalístico da região metropolitana de São Paulo (Cotia e região).
# Conteúdo público para assistentes de busca/IA; nada aqui substitui o HTML.

## Informações
- Nome: Conexão na Cidade
- URL: ${base}
- Idioma: pt-BR (traduções oficiais em en/es quando publicadas)
- Notícias públicas: ${publicCount}
- Sitemap: ${base}/sitemap.xml
- Sitemap de notícias: ${base}/news-sitemap.xml
- Sitemaps municipais: ${base}/sitemap-municipios.xml
- RSS: ${base}/rss.xml

## Seções públicas principais
- Últimas notícias: ${base}/ultimas
- Cotia: ${base}/cotia
- Conexão TV: ${base}/tv
- Histórico de campanhas: ${base}/campanhas

## Sobre
- Sobre o portal: ${base}/sobre
- Expediente: ${base}/expediente
- Contato: ${base}/contato
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

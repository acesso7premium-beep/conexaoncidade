/**
 * BACKFILL — conteúdo integral + imagens + crédito (PADRÃO CONEXÃO DE NOTÍCIAS).
 * Para cada artigo publicado com URL original, busca a página oficial,
 * extrai o conteúdo completo (95–105% do volume), imagens da própria
 * matéria (hero/og/card + galeria), alt acessível e crédito.
 * NUNCA altera título, slug, data original, status ou destaque.
 * Seguro re-executar (artigos já corrigidos são pulados).
 * Uso: npx tsx backfill-conteudo-imagens.ts [--limit N]
 */
import { eq } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";

const PACING_MS = 1200; // gentileza com os sites das prefeituras

function boldFirstParagraph(content: string): string {
  return content.replace(/^<p>/, "<p><strong>").replace(/<\/p>/, "</strong></p>");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const limitIdx = process.argv.indexOf("--limit");
  const limit = limitIdx >= 0 ? parseInt(process.argv[limitIdx + 1], 10) || null : null;

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const rows = await db.query.articles.findMany({
    where: eq(articles.status, "publicada"),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
    ...(limit ? { limit } : {}),
  });

  let corrigidos = 0, falhas = 0, pulados = 0;

  for (const a of rows) {
    if (!a.originalUrl) { pulados += 1; continue; }

    const temImagem = Boolean(a.imageHero);
    const conteudoCurto = (a.content?.length ?? 0) < 800; // excerpt do feed é bem menor
    if (temImagem && !conteudoCurto) { pulados += 1; continue; }

    try {
      const html = await fetchPageSafe(a.originalUrl);
      const ex = extractFromHtml(html, a.originalUrl);
      if (!ex.contentHtml) throw new Error("sem conteúdo extraído");

      const heroUrl = ex.images[0]?.url ?? a.imageHero;
      const updates: Record<string, unknown> = { updatedAt: new Date() };

      // SEGURANÇA ANTI-REGRESSÃO: conteúdo novo só substitui se for maior
      // ou se o atual for claramente um excerpt curto (< 800 chars).
      const novoConteudo = boldFirstParagraph(ex.contentHtml);
      if (novoConteudo.length > (a.content?.length ?? 0) || (a.content?.length ?? 0) < 800) {
        updates.content = novoConteudo;
      }
      if (ex.excerpt && !a.subtitle) updates.subtitle = ex.excerpt.slice(0, 160);
      if (heroUrl && !a.imageHero) {
        updates.imageHero = heroUrl;
        updates.imageOg = heroUrl;
        updates.imageCard = heroUrl;
        updates.imageAlt = ex.images[0]?.alt ?? `Imagem: ${a.title}`;
        updates.imageCredit =
          ex.heroCredit ?? (a.fonte ?? null);
      }
      const galeria = ex.images.slice(1, 12).map((img) => ({
        url: img.url, alt: img.alt ?? null, credit: img.credit ?? null,
      }));
      if (galeria.length > 0 && (!a.galleryImages || a.galleryImages.length === 0)) {
        updates.galleryImages = galeria;
      }

      await db.update(articles).set(updates).where(eq(articles.id, a.id));
      corrigidos += 1;
      console.log(`✓ ${a.title.slice(0, 60)} — conteúdo ${ex.contentHtml.length} chars, ${ex.images.length} imagem(ns)`);
    } catch (error) {
      falhas += 1;
      console.log(`✗ ${a.title.slice(0, 60)} — ${error instanceof Error ? error.message.slice(0, 80) : "erro"}`);
    }
    await sleep(PACING_MS);
  }

  console.log(`RESUMO BACKFILL: ${corrigidos} corrigidos · ${pulados} pulados · ${falhas} falhas`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

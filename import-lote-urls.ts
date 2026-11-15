/**
 * IMPORTADOR DE LOTE DE URLs (PADRÃO §30/§31 — autoaprovado).
 * Processa uma lista JSON [{url, publishedAt}] através do MESMO fluxo do radar:
 * dedup → extração integral → classificação → auditoria → importAndAutoApprove
 * → publicação (--publicar) → destaque automático → Conexão Agora.
 * Uma notícia por URL; nenhuma herda dados de outra (PADRÃO §31).
 * Uso: npx tsx import-lote-urls.ts /tmp/lote.json cotia [--publicar]
 */
import { eq } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles, liveUpdates, sources } from "@/lib/db/schema/editorial";
import { categories, cities } from "@/lib/db/schema/taxonomy";
import { slugify } from "@/lib/services/article-service";
import { transitionArticle } from "@/lib/services/article-service";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { auditEditorial } from "@/lib/editorial/audit";
import { classifyArticle } from "@/lib/editorial/classify";
import { classifyNature } from "@/lib/editorial/classify-nature";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";
import type { ArticleInput } from "@/lib/services/article-service";

const HOME_SLOTS = 3;

function boldFirstParagraph(content: string): string {
  return content.replace(/^<p>/, "<p><strong>").replace(/<\/p>/, "</strong></p>");
}

async function main() {
  const file = process.argv[2];
  const citySlug = process.argv[3];
  const publicar = process.argv.includes("--publicar");
  if (!file || !citySlug) {
    console.error("Uso: npx tsx import-lote-urls.ts <arquivo.json> <slug-cidade> [--publicar]");
    process.exit(1);
  }

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const city = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
  if (!city) throw new Error(`Cidade não cadastrada: ${citySlug}`);
  const source = await db.query.sources.findFirst({ where: eq(sources.cityId, city.id) });
  const actor = await getSystemActor();

  const lote: { url: string; publishedAt: string }[] = JSON.parse(
    require("node:fs").readFileSync(file, "utf-8")
  );

  console.log(`Importando ${lote.length} URL(s) de ${city.name} — modo: ${publicar ? "publicar" : "rascunho"}`);

  let publicadas = 0, rascunhos = 0, duplicadas = 0, falhas = 0, naturezaBloqueadas = 0;

  for (const item of lote) {
    try {
      const html = await fetchPageSafe(item.url);
      const ex = extractFromHtml(html, item.url);
      const title = ex.title ?? item.url;
      const content = ex.contentHtml
        ? boldFirstParagraph(ex.contentHtml)
        : "<p>Conteúdo a ser apurado pela redação.</p>";
      const heroUrl = ex.imageUrl ?? ex.images[0]?.url ?? null;

      const duplicate = await findDuplicateArticle({ url: item.url, title });
      if (duplicate) {
        console.log(`• DUPLICADA — ${title.slice(0, 60)}`);
        duplicadas += 1;
        continue;
      }

      const classification = classifyArticle({ title, content, cityName: city.name });
      const category = await db.query.categories.findFirst({
        where: eq(categories.slug, classification.categorySlug),
      });

      const normalizedInput: ArticleInput = {
        title,
        slug: slugify(title).slice(0, 100).replace(/-+$/, "") || `lote-${Date.now()}`,
        content,
        subtitle: ex.excerpt?.slice(0, 160) ?? null,
        fonte: source?.name ?? null,
        originalUrl: item.url,
        originalPublishedAt:
          ex.originalPublishedAt ?? item.publishedAt ?? null,
        imageCard: heroUrl,
        imageHero: heroUrl,
        imageOg: heroUrl,
        imageAlt: ex.images[0]?.alt ?? (heroUrl ? `Imagem: ${title}` : null),
        imageCredit: ex.heroCredit ?? (heroUrl ? (source?.name ?? null) : null),
        galleryImages: ex.images.slice(1, 12).map((img) => ({
          url: img.url, alt: img.alt ?? null, credit: img.credit ?? null,
        })),
        categoryId: category?.id ?? null,
        tagNames: classification.tagNames,
        summaryPoints: null,
      };

      const audit = auditEditorial({
        hasSource: Boolean(source),
        originalPublishedAt: normalizedInput.originalPublishedAt ?? null,
        title,
        content,
        imageBelongsToArticle: Boolean(heroUrl),
        hasImage: Boolean(heroUrl),
        categoryValid: true,
        tags: classification.tagNames,
        seoMetaDescription: ex.excerpt?.slice(0, 200) ?? null,
        seoMetaTitle: null,
        htmlHasScript: false,
        duplicate: false,
        excerpt: ex.excerpt,
      });

      // GATE MÓDULO B — natureza editorial decide ANTES de qualquer publicação.
      const natureGate = classifyNature({
        title,
        content,
        sourceName: source?.name ?? null,
        sourceType: source?.type ?? null,
        url: item.url,
      });

      const result = await importAndAutoApprove({
        sourceId: source?.id ?? null,
        normalizedInput,
        title,
        url: item.url,
        audit,
        actor,
        natureGate: {
          nature: natureGate.nature,
          reason: natureGate.reason,
          confidence: natureGate.confidence,
        },
      });

      if (!result.ok || !result.articleId) {
        console.log(`✗ ${result.reason ?? "falha"} — ${title.slice(0, 60)}`);
        falhas += 1;
        continue;
      }

      await db
        .update(articles)
        .set({ cityId: city.id })
        .where(eq(articles.id, result.articleId));

      if (!publicar || result.status !== "aguardando_revisao") {
        if (result.status === "bloqueada" && result.reason?.includes("Natureza editorial")) {
          console.log(`⛔ ${natureGate.nature.toUpperCase()} — ${title.slice(0, 60)}`);
          naturezaBloqueadas += 1;
        } else {
          console.log(`• RASCUNHO — ${title.slice(0, 60)}`);
          rascunhos += 1;
        }
        continue;
      }

      const pub = await transitionArticle(actor, result.articleId, "publicar");
      if (pub.error) {
        console.log(`⚠ FILA (${pub.error}) — ${title.slice(0, 60)}`);
        falhas += 1;
        continue;
      }
      publicadas += 1;
      console.log(`✓ PUBLICADA — ${title.slice(0, 60)}`);

      // Destaque automático (hero da home nunca fica vazio)
      const featured = await db.query.articles.findFirst({
        where: eq(articles.destaque, "featured"),
      });
      if (!featured) {
        await db.update(articles).set({ destaque: "featured" }).where(eq(articles.id, result.articleId));
      } else {
        const homeArticles = await db.query.articles.findMany({
          where: eq(articles.destaque, "home"),
          limit: HOME_SLOTS,
        });
        if (homeArticles.length < HOME_SLOTS) {
          await db.update(articles).set({ destaque: "home" }).where(eq(articles.id, result.articleId));
        }
      }

      // Conexão Agora
      await db.insert(liveUpdates).values({
        title,
        description: ex.excerpt?.slice(0, 240) ?? null,
        time: new Date(),
        cityId: city.id,
        local: `Prefeitura de ${city.name}`,
        url: `/noticia/${normalizedInput.slug}`,
        imageUrl: heroUrl ?? null,
        priority: "info",
        isActive: true,
        publishedBy: actor.actorId,
      });
    } catch (error) {
      falhas += 1;
      console.log(`✗ ERRO — ${item.url.slice(0, 60)} — ${error instanceof Error ? error.message.slice(0, 80) : "erro"}`);
    }
  }

  console.log(`RESUMO: ${publicadas} publicadas · ${rascunhos} rascunhos · ${naturezaBloqueadas} bloqueadas pela natureza editorial · ${duplicadas} duplicadas · ${falhas} falhas`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

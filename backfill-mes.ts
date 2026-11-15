/**
 * BACKFILL MENSAL (PADRÃO §32/§40) — importa TODAS as notícias de um mês
 * do arquivo oficial da Prefeitura de Cotia, autoaprovado, com REGRA DE
 * IMAGEM OBRIGATÓRIA: nenhuma notícia avança sem imagem — se faltar,
 * reextrai da fonte antes de terminar o mês (e só então o mês seguinte).
 *
 * Uso: npx tsx backfill-mes.ts <MM>   (ex.: backfill-mes.ts 07)
 */
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles, liveUpdates, sources } from "@/lib/db/schema/editorial";
import { categories, cities } from "@/lib/db/schema/taxonomy";
import { slugify, transitionArticle } from "@/lib/services/article-service";
import { getSystemActor, importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { auditEditorial } from "@/lib/editorial/audit";
import { classifyArticle } from "@/lib/editorial/classify";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";
import type { ArticleInput } from "@/lib/services/article-service";

const HOME_SLOTS = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function boldFirstParagraph(c: string): string {
  return c.replace(/^<p>/, "<p><strong>").replace(/<\/p>/, "</strong></p>");
}

async function main() {
  const mm = process.argv[2];
  if (!/^(0[1-9]|1[0-2])$/.test(mm ?? "")) {
    console.error("Uso: npx tsx backfill-mes.ts <MM> (01-12)");
    process.exit(1);
  }
  const inicio = `2026-${mm}-01T00:00:00Z`;
  const fim = mm === "12" ? "2027-01-01T00:00:00Z" : `2026-${String(Number(mm) + 1).padStart(2, "0")}-01T00:00:00Z`;

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const city = await db.query.cities.findFirst({ where: eq(cities.slug, "cotia") });
  if (!city) throw new Error("Cidade cotia não cadastrada.");
  const source = await db.query.sources.findFirst({ where: eq(sources.cityId, city.id) });
  const actor = await getSystemActor();

  // 1) Arquivo oficial do mês
  const archiveUrl = `https://cotia.sp.gov.br/2026/${mm}/`;
  const html = await fetchPageSafe(archiveUrl);
  const blocks = html.split('<article class="jeg_post');
  const lote: { url: string; dia: number }[] = [];
  const vistos = new Set<string>();
  for (const b of blocks) {
    const t = /<h3 class="jeg_post_title">\s*<a href="(https:\/\/cotia\.sp\.gov\.br\/([a-z0-9-]+)\/)"[^>]*>(.*?)<\/a>/.exec(b);
    const d = /jeg_meta_date"><a[^>]*>\s*(?:<i[^>]*><\/i>\s*)?(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(b);
    if (t && d && Number(d[2]) === Number(mm) && Number(d[3]) === 2026 && !vistos.has(t[1])) {
      vistos.add(t[1]);
      lote.push({ url: t[1], dia: Number(d[1]) });
    }
  }
  console.log(`📅 ${mm}/2026 — ${lote.length} notícia(s) no arquivo oficial`);

  // 2) Importar uma a uma (dedup por URL/título)
  let publicadas = 0, duplicadas = 0, falhas = 0;
  for (const item of lote) {
    try {
      const pageHtml = await fetchPageSafe(item.url);
      const ex = extractFromHtml(pageHtml, item.url);
      const title = ex.title ?? item.url;
      const dup = await findDuplicateArticle({ url: item.url, title });
      if (dup) { duplicadas += 1; console.log(`• DUPLICADA — ${title.slice(0, 55)}`); continue; }

      const content = ex.contentHtml
        ? boldFirstParagraph(ex.contentHtml)
        : "<p>Conteúdo a ser apurado pela redação.</p>";
      const heroUrl = ex.imageUrl ?? ex.images[0]?.url ?? null;
      const cls = classifyArticle({ title, content, cityName: city.name });
      const category = await db.query.categories.findFirst({
        where: eq(categories.slug, cls.categorySlug),
      });

      const normalizedInput: ArticleInput = {
        title,
        slug: slugify(title).slice(0, 100).replace(/-+$/, "") || `mes-${Date.now()}`,
        content,
        subtitle: ex.excerpt?.slice(0, 160) ?? null,
        fonte: source?.name ?? null,
        originalUrl: item.url,
        originalPublishedAt: ex.originalPublishedAt ?? `2026-${mm}-${String(item.dia).padStart(2, "0")}T00:00:00Z`,
        imageCard: heroUrl, imageHero: heroUrl, imageOg: heroUrl,
        imageAlt: ex.images[0]?.alt ?? (heroUrl ? `Imagem: ${title}` : null),
        imageCredit: ex.heroCredit ?? (heroUrl ? (source?.name ?? null) : null),
        galleryImages: ex.images.slice(1, 12).map((img) => ({ url: img.url, alt: img.alt ?? null, credit: img.credit ?? null })),
        categoryId: category?.id ?? null,
        tagNames: cls.tagNames,
        summaryPoints: null,
      };

      const audit = auditEditorial({
        hasSource: Boolean(source),
        originalPublishedAt: normalizedInput.originalPublishedAt ?? null,
        title, content,
        imageBelongsToArticle: Boolean(heroUrl),
        hasImage: Boolean(heroUrl),
        categoryValid: true,
        tags: cls.tagNames,
        seoMetaDescription: ex.excerpt?.slice(0, 200) ?? null,
        seoMetaTitle: null,
        htmlHasScript: false,
        duplicate: false,
        excerpt: ex.excerpt,
      });

      const result = await importAndAutoApprove({
        sourceId: source?.id ?? null, normalizedInput, title, url: item.url, audit, actor,
      });
      if (!result.ok || !result.articleId) {
        falhas += 1;
        console.log(`✗ ${result.reason ?? "falha"} — ${title.slice(0, 55)}`);
        continue;
      }
      await db.update(articles).set({ cityId: city.id }).where(eq(articles.id, result.articleId));

      if (result.status === "aguardando_revisao") {
        const pub = await transitionArticle(actor, result.articleId, "publicar");
        if (pub.error) { falhas += 1; console.log(`⚠ FILA — ${title.slice(0, 55)}`); continue; }
      }

      const featured = await db.query.articles.findFirst({ where: eq(articles.destaque, "featured") });
      if (!featured) {
        await db.update(articles).set({ destaque: "featured" }).where(eq(articles.id, result.articleId));
      } else {
        const homeArts = await db.query.articles.findMany({ where: eq(articles.destaque, "home"), limit: HOME_SLOTS });
        if (homeArts.length < HOME_SLOTS) {
          await db.update(articles).set({ destaque: "home" }).where(eq(articles.id, result.articleId));
        }
      }
      await db.insert(liveUpdates).values({
        title, description: ex.excerpt?.slice(0, 240) ?? null, time: new Date(),
        cityId: city.id, local: `Prefeitura de ${city.name}`,
        url: `/noticia/${normalizedInput.slug}`, imageUrl: heroUrl ?? null,
        priority: "info", isActive: true, publishedBy: actor.actorId,
      });
      publicadas += 1;
      console.log(`✓ ${title.slice(0, 55)}`);
    } catch (e) {
      falhas += 1;
      console.log(`✗ ERRO — ${item.url.slice(0, 55)} — ${e instanceof Error ? e.message.slice(0, 60) : "erro"}`);
    }
    await sleep(400);
  }

  // 3) REGRA DE IMAGEM OBRIGATÓRIA: nenhuma notícia do mês avança sem imagem
  const semImagem = await db.query.articles.findMany({
    where: and(
      eq(articles.status, "publicada"),
      eq(articles.cityId, city.id),
      gte(articles.originalPublishedAt, new Date(inicio)),
      lt(articles.originalPublishedAt, new Date(fim)),
      isNull(articles.imageHero),
    ),
  });

  let corrigidas = 0;
  for (const a of semImagem) {
    try {
      const pageHtml = await fetchPageSafe(a.originalUrl!);
      const ex = extractFromHtml(pageHtml, a.originalUrl!);
      const hero = ex.imageUrl ?? ex.images[0]?.url ?? null;
      if (hero) {
        await db.update(articles).set({
          imageHero: hero, imageOg: hero, imageCard: hero,
          imageAlt: ex.images[0]?.alt ?? `Imagem: ${a.title}`,
          imageCredit: ex.heroCredit ?? (a.fonte ?? null),
          galleryImages: ex.images.slice(1, 12).map((img) => ({ url: img.url, alt: img.alt ?? null, credit: img.credit ?? null })),
        }).where(eq(articles.id, a.id));
        corrigidas += 1;
        console.log(`🖼 IMAGEM CORRIGIDA — ${a.title.slice(0, 55)}`);
      } else {
        console.log(`🚩 SEM IMAGEM NA FONTE — ${a.title.slice(0, 55)} (${a.originalUrl?.slice(0, 60)})`);
      }
    } catch (e) {
      console.log(`🚩 NÃO FOI POSSÍVEL VERIFICAR — ${a.title.slice(0, 55)}`);
    }
    await sleep(400);
  }

  const restantes = semImagem.length - corrigidas;
  console.log(`RESUMO ${mm}/2026: ${publicadas} publicadas · ${duplicadas} duplicadas · ${falhas} falhas · ${corrigidas} imagens corrigidas · ${restantes} SEM IMAGEM`);
  process.exit(restantes === 0 ? 0 : 2);
}

main().catch((e) => { console.error(e); process.exit(1); });

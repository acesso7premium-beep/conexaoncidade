/**
 * BACKFILL MENSAL MULTI-FONTE (PADRÃO §32/§40) — importa TODAS as notícias
 * de um mês do arquivo oficial da prefeitura, autoaprovado, com a REGRA DE
 * IMAGEM OBRIGATÓRIA (nenhuma notícia avança sem imagem).
 *
 * Uso: npx tsx backfill-mes-fonte.ts <MM> <modo> [--cidade <slug>]
 *   modos: cotia (JNews jeg_post) · osasco (h3.the-title) · itapevi (noticias.itapevi.sp.gov.br)
 *
 * A data exata de cada notícia vem SEMPRE da página da matéria
 * (article:published_time) — o arquivo mensal serve apenas para listar URLs.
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

const FONTES: Record<string, { dominio: string; cidade: string; arquivo: (mm: string) => string }> = {
  cotia: {
    dominio: "cotia.sp.gov.br",
    cidade: "cotia",
    arquivo: (mm) => `https://cotia.sp.gov.br/2026/${mm}/`,
  },
  osasco: {
    dominio: "osasco.sp.gov.br",
    cidade: "osasco",
    arquivo: (mm) => `https://osasco.sp.gov.br/2026/${mm}/`,
  },
  itapevi: {
    dominio: "noticias.itapevi.sp.gov.br",
    cidade: "itapevi",
    arquivo: (mm) => `https://noticias.itapevi.sp.gov.br/2026/${mm}/`,
  },
};

function boldFirstParagraph(c: string): string {
  return c.replace(/^<p>/, "<p><strong>").replace(/<\/p>/, "</strong></p>");
}

function parseArchive(html: string, modo: string, dominio: string): string[] {
  const urls = new Set<string>();
  const dom = dominio.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const linkRe = new RegExp(`href="(https://${dom}/[a-z0-9-]+/)"`, "g");
  let m: RegExpExecArray | null;
  if (modo === "cotia" || modo === "osasco") {
    // blocos de post — o título está dentro do bloco; só aceita links de post
    const blocks = html.split(modo === "cotia" ? '<article class="jeg_post' : '<h3 class="the-title">');
    for (const b of blocks) {
      const t = modo === "cotia"
        ? /<h3 class="jeg_post_title">\s*<a href="(https:\/\/[a-z0-9.]+\.sp\.gov\.br\/[a-z0-9-]+\/)"[^>]*>/.exec(b)
        : /<a href="(https:\/\/[a-z0-9.]+\.sp\.gov\.br\/[a-z0-9-]+\/)"[^>]*>/.exec(b);
      if (t) urls.add(t[1]);
    }
  } else {
    // itapevi: todos os links de post da página do mês
    while ((m = linkRe.exec(html)) !== null) {
      const u = m[1];
      if (!/\/url\/$|\/wp-content\//.test(u)) urls.add(u);
    }
  }
  return [...urls];
}

async function main() {
  const mm = process.argv[2];
  const modo = process.argv[3] ?? "cotia";
  const fonte = FONTES[modo];
  if (!fonte) {
    console.error("Modo inválido. Use: cotia | osasco | itapevi");
    process.exit(1);
  }
  if (!/^(0[1-9]|1[0-2])$/.test(mm ?? "")) {
    console.error("Uso: npx tsx backfill-mes-fonte.ts <MM> <modo>");
    process.exit(1);
  }
  const inicio = `2026-${mm}-01T00:00:00Z`;
  const fim = mm === "12" ? "2027-01-01T00:00:00Z" : `2026-${String(Number(mm) + 1).padStart(2, "0")}-01T00:00:00Z`;

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const city = await db.query.cities.findFirst({ where: eq(cities.slug, fonte.cidade) });
  if (!city) throw new Error(`Cidade não cadastrada: ${fonte.cidade}`);
  const source = await db.query.sources.findFirst({ where: eq(sources.cityId, city.id) });
  const actor = await getSystemActor();

  const html = await fetchPageSafe(fonte.arquivo(mm));
  const lote = parseArchive(html, modo, fonte.dominio);
  console.log(`📅 ${mm}/2026 — ${fonte.cidade}: ${lote.length} URL(s) no arquivo`);

  let publicadas = 0, duplicadas = 0, falhas = 0;
  for (const url of lote) {
    try {
      const pageHtml = await fetchPageSafe(url);
      const ex = extractFromHtml(pageHtml, url);
      const title = ex.title ?? url;
      const dup = await findDuplicateArticle({ url, title });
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
        slug: slugify(title).slice(0, 100).replace(/-+$/, "") || `fonte-${Date.now()}`,
        content,
        subtitle: ex.excerpt?.slice(0, 160) ?? null,
        fonte: source?.name ?? null,
        originalUrl: url,
        originalPublishedAt: ex.originalPublishedAt ?? `${inicio.slice(0, 7)}-01T00:00:00Z`,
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
        sourceId: source?.id ?? null, normalizedInput, title, url, audit, actor,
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
      console.log(`✗ ERRO — ${url.slice(0, 55)} — ${e instanceof Error ? e.message.slice(0, 60) : "erro"}`);
    }
    await sleep(400);
  }

  // REGRA DE IMAGEM OBRIGATÓRIA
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
        console.log(`🚩 SEM IMAGEM NA FONTE — ${a.title.slice(0, 55)}`);
      }
    } catch {
      console.log(`🚩 NÃO FOI POSSÍVEL VERIFICAR — ${a.title.slice(0, 55)}`);
    }
    await sleep(400);
  }

  const restantes = semImagem.length - corrigidas;
  console.log(`RESUMO ${mm}/2026 ${fonte.cidade}: ${publicadas} publicadas · ${duplicadas} duplicadas · ${falhas} falhas · ${corrigidas} imagens corrigidas · ${restantes} SEM IMAGEM`);
  process.exit(restantes === 0 ? 0 : 2);
}

main().catch((e) => { console.error(e); process.exit(1); });

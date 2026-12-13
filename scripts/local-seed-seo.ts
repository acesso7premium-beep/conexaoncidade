/**
 * SEED DE TESTE LOCAL — PRT 021.1 (SEO / JSON-LD / idiomas / sitemaps).
 * Semeia exclusivamente no banco LOCAL do lab 021 (porta 5462):
 *  - 4 cenários de hreflang do §6.2 (só PT · PT+EN · PT+ES · PT+EN+ES)
 *  - casos de exclusão (arquivada, rascunho, tradução rascunho/orfã)
 *  - 2 cidades, 4 categorias (1 inativa), 1 autor, 2 webstories (1 publicada)
 *  - 1 notícia recente com caracteres especiais no título (escape do news:title)
 *  - 1 notícia antiga (fora do news-sitemap, dentro do sitemap principal)
 *
 * SEGURANÇA: recusa executar se o DATABASE_URL não apontar para
 * localhost/127.0.0.1 (regra §85: fixtures só em testes — nunca produz).
 * Idempotente: remove as fixtures anteriores (prefixo lab-021) e recria.
 * Tudo identificado como TESTE LOCAL — nunca confundir com dados reais.
 *
 * Uso: npx tsx scripts/local-seed-seo.ts
 */
import { config as loadEnv } from "dotenv";
import { inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { authors, categories, cities } from "@/lib/db/schema/taxonomy";
import { webstories, webstorySlides } from "@/lib/db/schema/media";

loadEnv({ path: ".env.local" });

const HOURS_AGO = (h: number) => new Date(Date.now() - h * 3600_000);

function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /localhost|127\.0\.0\.1/.test(url);
}

const TEST_ARTICLE_SLUGS = [
  "lab-021-somente-pt",
  "lab-021-pt-en",
  "lab-021-pt-es",
  "lab-021-pt-en-es",
  "lab-021-arquivada",
  "lab-021-rascunho",
  "lab-021-recente-escape",
  "lab-021-antiga",
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!isLocalUrl(url)) {
    console.error(`ABORTADO: DATABASE_URL não é local (${url ? "remoto" : "ausente"}). Este script só roda no lab.`);
    process.exit(1);
  }
  const db = getDb();
  if (!db) {
    console.error("ABORTADO: sem conexão com o banco.");
    process.exit(1);
  }

  // ── Idempotência: limpa fixtures anteriores (prefixo lab-021) ──
  const prevArticles = await db.query.articles.findMany({
    where: inArray(articles.slug, TEST_ARTICLE_SLUGS),
    columns: { id: true },
  });
  if (prevArticles.length > 0) {
    await db.delete(articles).where(inArray(articles.slug, TEST_ARTICLE_SLUGS));
    console.log(`Removidos ${prevArticles.length} artigos de teste anteriores (traduções em cascata).`);
  }
  await db.delete(webstories).where(inArray(webstories.slug, ["lab-021-story", "lab-021-story-rascunho"]));
  await db.delete(categories).where(inArray(categories.slug, ["saude", "mobilidade", "cultura", "esportes"]));
  await db.delete(cities).where(inArray(cities.slug, ["cotia", "osasco"]));
  await db.delete(authors).where(inArray(authors.slug, ["teste-local-prt-021"]));

  // ── Cidades / categorias / autor ──
  const [cotia] = await db.insert(cities).values({ name: "Cotia", slug: "cotia", state: "SP" }).returning();
  const [osasco] = await db.insert(cities).values({ name: "Osasco", slug: "osasco", state: "SP" }).returning();

  const [catSaude] = await db.insert(categories).values({ name: "Saúde", slug: "saude", position: 1, isActive: true }).returning();
  const [catMobilidade] = await db.insert(categories).values({ name: "Mobilidade", slug: "mobilidade", position: 2, isActive: true }).returning();
  const [catCultura] = await db.insert(categories).values({ name: "Cultura", slug: "cultura", position: 3, isActive: true }).returning();
  await db.insert(categories).values({ name: "Esportes", slug: "esportes", position: 4, isActive: false });

  const [author] = await db.insert(authors)
    .values({ name: "TESTE LOCAL PRT 021 (nunca produzir)", slug: "teste-local-prt-021" })
    .returning();

  // ── Artigos (fixtures) ──
  const baseImage = "https://cotia.sp.gov.br/wp-content/uploads/2026/11/compress_20261112_122718_8698-scaled.jpg";

  const makeArticle = (o: {
    slug: string;
    title: string;
    status: "publicada" | "rascunho" | "arquivada";
    publishedAt: Date;
    categoryId?: string;
    cityId?: string;
    authorId?: string;
    updatedAt?: Date;
  }) =>
    db.insert(articles).values({
      title: o.title,
      slug: o.slug,
      status: o.status,
      publishedAt: o.publishedAt,
      createdAt: o.publishedAt,
      updatedAt: o.updatedAt ?? o.publishedAt,
      subtitle: "Linha fina de teste local (nunca produzir).",
      chapeu: "Teste",
      content: "<p>Conteúdo de teste local — PRT 021.1.</p><h2>Seção</h2><p>Parágrafo.</p>",
      imageHero: baseImage,
      imageAlt: "Imagem de teste local",
      categoryId: o.categoryId ?? null,
      cityId: o.cityId ?? null,
      authorId: o.authorId ?? null,
    });

  await makeArticle({ slug: "lab-021-somente-pt", title: "Cenário 1 — somente português (teste local)", status: "publicada", publishedAt: HOURS_AGO(2), categoryId: catSaude.id, cityId: cotia.id });
  await makeArticle({ slug: "lab-021-pt-en", title: "Cenário 2 — português e inglês (teste local)", status: "publicada", publishedAt: HOURS_AGO(3), categoryId: catMobilidade.id, cityId: cotia.id, authorId: author.id });
  await makeArticle({ slug: "lab-021-pt-es", title: "Cenário 3 — português e espanhol (teste local)", status: "publicada", publishedAt: HOURS_AGO(4), categoryId: catCultura.id, cityId: osasco.id, authorId: author.id });
  await makeArticle({ slug: "lab-021-pt-en-es", title: "Cenário 4 — três idiomas (teste local)", status: "publicada", publishedAt: HOURS_AGO(5), categoryId: catSaude.id, cityId: osasco.id });
  await makeArticle({ slug: "lab-021-arquivada", title: "Arquivada — fora de sitemap/feeds (teste local)", status: "arquivada", publishedAt: HOURS_AGO(6), categoryId: catSaude.id });
  await makeArticle({ slug: "lab-021-rascunho", title: "Rascunho — fora de sitemap/feeds (teste local)", status: "rascunho", publishedAt: HOURS_AGO(7), categoryId: catCultura.id });
  await makeArticle({
    slug: "lab-021-recente-escape",
    title: `Mutirão de "saúde" & <vacinação> em Cotia (teste local)`,
    status: "publicada",
    publishedAt: HOURS_AGO(1),
    categoryId: catSaude.id,
    cityId: cotia.id,
    updatedAt: HOURS_AGO(0.5),
  });
  await makeArticle({ slug: "lab-021-antiga", title: "Antiga — fora do news-sitemap (teste local)", status: "publicada", publishedAt: HOURS_AGO(24 * 10), categoryId: catMobilidade.id });

  const articleIds: Record<string, string> = {};
  for (const slug of TEST_ARTICLE_SLUGS) {
    const row = await db.query.articles.findFirst({ where: inArray(articles.slug, [slug]), columns: { id: true, slug: true } });
    if (row) articleIds[row.slug] = row.id;
  }

  // ── Traduções ──
  const makeTranslation = (o: {
    articleId: string;
    language: "en" | "es";
    slug: string;
    title: string;
    status: "publicada" | "gerando";
  }) =>
    db.insert(articleTranslations).values({
      articleId: o.articleId,
      language: o.language,
      slug: o.slug,
      title: o.title,
      subtitle: "Local test translation subtitle.",
      summary: "Local test translation summary.",
      content: "<p>Local test translation content.</p>",
      status: o.status,
      sourceVersion: 1,
    });

  await makeTranslation({ articleId: articleIds["lab-021-pt-en"], language: "en", slug: "en-lab-021-pt-en", title: "Scenario 2 — Portuguese and English (local test)", status: "publicada" });

  await makeTranslation({ articleId: articleIds["lab-021-pt-es"], language: "es", slug: "es-lab-021-pt-es", title: "Escenario 3 — portugués y español (prueba local)", status: "publicada" });
  // EN rascunho no cenário 3: NÃO deve gerar hreflang nem sitemap.
  await makeTranslation({ articleId: articleIds["lab-021-pt-es"], language: "en", slug: "en-lab-021-pt-es-rascunho", title: "Scenario 3 draft EN (local test)", status: "gerando" });

  await makeTranslation({ articleId: articleIds["lab-021-pt-en-es"], language: "en", slug: "en-lab-021-pt-en-es", title: "Scenario 4 — three languages (local test)", status: "publicada" });
  await makeTranslation({ articleId: articleIds["lab-021-pt-en-es"], language: "es", slug: "es-lab-021-pt-en-es", title: "Escenario 4 — tres idiomas (prueba local)", status: "publicada" });

  // Tradução publicada de artigo ARQUIVADO: não elegível para sitemap/hreflang.
  await makeTranslation({ articleId: articleIds["lab-021-arquivada"], language: "en", slug: "en-lab-021-arquivada", title: "Archived article EN (local test)", status: "publicada" });

  // ── Webstories ──
  const [story] = await db
    .insert(webstories)
    .values({
      title: "Web Story de teste local (nunca produzir)",
      slug: "lab-021-story",
      status: "publicada",
      publishedAt: HOURS_AGO(1.5),
      articleId: articleIds["lab-021-somente-pt"],
    })
    .returning({ id: webstories.id });
  // 2 slides para exercitar o player real (imagem + texto + CTA).
  await db.insert(webstorySlides).values([
    {
      webstoryId: story.id,
      imageUrl:
        "https://cotia.sp.gov.br/wp-content/uploads/2026/11/compress_20261112_122718_8698-scaled.jpg",
      text: "Tela 1 — Web Story de teste local (nunca produzir)",
      position: 0,
      linkUrl: "http://localhost:3211/noticia/lab-021-somente-pt",
    },
    {
      webstoryId: story.id,
      imageUrl: null,
      text: "Tela 2 — sem imagem: deve cair no gradiente (guarda do player)",
      position: 1,
    },
  ]);
  await db.insert(webstories).values({
    title: "Web Story rascunho (nunca produzir)",
    slug: "lab-021-story-rascunho",
    status: "rascunho",
    articleId: articleIds["lab-021-pt-en"],
  });

  console.log("Seed concluído:");
  console.log(`  artigos: ${TEST_ARTICLE_SLUGS.length} (4 cenários + arquivada + rascunho + escape + antiga)`);
  console.log("  traduções publicadas: 5 (en:3, es:2) · gerando: 1 · órfã de arquivada: 1");
  console.log("  cidades: 2 · categorias: 4 (1 inativa) · autor: 1 · webstories: 2 (1 publicada)");
}

main().catch((error) => {
  console.error("Falha no seed:", error);
  process.exit(1);
});

import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { and, eq } from "drizzle-orm";
import { siteConfig } from "@/lib/config";

/**
 * PRT 021.1 · GATE B1 — integração do sitemap com o banco do lab (S-021.5).
 *
 * Roda SOMENTE com DATABASE_URL apontando para um banco LOCAL (lab 5462,
 * semeado por scripts/local-seed-seo.ts). Sem env local, o bloco é pulado.
 * Somente leitura — nenhuma escrita.
 *
 * Uso: DATABASE_URL=postgres://conexao:conexao@127.0.0.1:5462/conexao \
 *        npx vitest run tests/prt0211-sitemap-integration.test.ts
 */

const IS_LOCAL_DB = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");

describe.skipIf(!IS_LOCAL_DB)(
  "PRT 021.1 · sitemap — registros elegíveis × URLs produzidas (lab local)",
  () => {
    let sitemapEntries: Awaited<ReturnType<typeof import("@/app/sitemap").default>> = [];

    beforeAll(async () => {
      const { default: generateSitemap } = await import("@/app/sitemap");
      sitemapEntries = await generateSitemap();
    });

    it("produz exatamente as notícias publicadas (arquivada e rascunho fora)", async () => {
      const db = getDb();
      expect(db).not.toBeNull();
      const published = await db!.query.articles.findMany({
        where: eq(articles.status, "publicada"),
        columns: { slug: true },
      });
      const urls = sitemapEntries.filter(
        (e) => /\/noticia\/[^/]+$/.test(e.url) && !e.url.includes("/es/noticia/")
      );
      const expected = published.map((a) => `${siteConfig.url}/noticia/${a.slug}`);
      expect(urls.map((e) => e.url).sort()).toEqual(expected.sort());
      expect(urls.map((e) => e.url)).not.toContain(`${siteConfig.url}/noticia/lab-021-arquivada`);
      expect(urls.map((e) => e.url)).not.toContain(`${siteConfig.url}/noticia/lab-021-rascunho`);
    });

    it("inclui somente traduções efetivamente publicadas de artigos publicados", async () => {
      const db = getDb();
      const eligible = await db!
        .select({ slug: articleTranslations.slug })
        .from(articleTranslations)
        .innerJoin(articles, eq(articleTranslations.articleId, articles.id))
        .where(
          and(
            eq(articleTranslations.status, "publicada"),
            eq(articles.status, "publicada")
          )
        );
      const eligibleUrls = new Set(
        eligible.map((t) => `${siteConfig.url}/${t.slug.startsWith("en") ? "en/news" : "es/noticia"}/${t.slug}`)
      );
      const produced = new Set(
        sitemapEntries
          .filter((e) => e.url.includes("/en/news/") || e.url.includes("/es/noticia/"))
          .map((e) => e.url)
      );
      expect([...produced].sort()).toEqual([...eligibleUrls].sort());
      // Exclusões explícitas do seed:
      expect(produced).not.toContain(`${siteConfig.url}/en/news/en-lab-021-pt-es-rascunho`);
      expect(produced).not.toContain(`${siteConfig.url}/en/news/en-lab-021-arquivada`);
    });

    it("hreflang simétrico nos 4 cenários do §6.2", () => {
      const byUrl = new Map(sitemapEntries.map((e) => [e.url, e]));
      const langs = (slug: string) =>
        (byUrl.get(`${siteConfig.url}/noticia/${slug}`)?.alternates?.languages ?? {}) as Record<
          string,
          string
        >;
      // Só PT
      expect(Object.keys(langs("lab-021-somente-pt")).sort()).toEqual(["pt-BR"]);
      // PT + EN
      expect(Object.keys(langs("lab-021-pt-en")).sort()).toEqual(["en", "pt-BR"]);
      expect(langs("lab-021-pt-en").en).toBe(`${siteConfig.url}/en/news/en-lab-021-pt-en`);
      // PT + ES
      expect(Object.keys(langs("lab-021-pt-es")).sort()).toEqual(["es", "pt-BR"]);
      expect(langs("lab-021-pt-es").es).toBe(`${siteConfig.url}/es/noticia/es-lab-021-pt-es`);
      // Três idiomas
      expect(Object.keys(langs("lab-021-pt-en-es")).sort()).toEqual(["en", "es", "pt-BR"]);
    });

    it("inclui as editorias ativas e exclui as inativas (S-021.5)", () => {
      const categoriaUrls = sitemapEntries.filter((e) => e.url.includes("/categoria/"));
      for (const slug of ["saude", "mobilidade", "cultura"]) {
        expect(categoriaUrls.map((e) => e.url)).toContain(`${siteConfig.url}/categoria/${slug}`);
      }
      expect(categoriaUrls.map((e) => e.url)).not.toContain(
        `${siteConfig.url}/categoria/esportes`
      );
    });

    it("inclui /webstories (índice) e não gera URLs duplicadas", () => {
      const urls = sitemapEntries.map((e) => e.url);
      expect(urls).toContain(`${siteConfig.url}/webstories`);
      expect(new Set(urls).size).toBe(urls.length);
    });

    it("canonical coerente: todas as URLs usam o domínio configurado", () => {
      for (const entry of sitemapEntries) {
        expect(entry.url.startsWith(siteConfig.url)).toBe(true);
      }
    });
  }
);

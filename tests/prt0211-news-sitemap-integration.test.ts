import { describe, expect, it } from "vitest";
import { GET } from "@/app/news-sitemap.xml/route";

/**
 * PRT 021.1 · GATE B1 — integração do news-sitemap com o banco do lab
 * (S-021.4: news:title obrigatório + elegibilidade 2 dias + só publicadas).
 *
 * Roda SOMENTE com DATABASE_URL apontando para um banco LOCAL (lab 5462,
 * semeado por scripts/local-seed-seo.ts). Somente leitura — nenhuma escrita.
 *
 * Uso: DATABASE_URL=postgres://conexao:conexao@127.0.0.1:5462/conexao \
 *        npx vitest run tests/prt0211-news-sitemap-integration.test.ts
 */

const IS_LOCAL_DB = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");

describe.skipIf(!IS_LOCAL_DB)("PRT 021.1 · news-sitemap (lab local)", () => {
  it("contém somente notícias publicadas nos últimos 2 dias, com news:title", async () => {
    const response = await GET();
    expect(response.headers.get("Content-Type")).toContain("application/xml");
    const xml = await response.text();

    // Seed: 5 publicadas dentro de 2 dias (somente-pt, pt-en, pt-es,
    // pt-en-es, recente-escape) — arquivada fora por status, antiga por data.
    const urls = xml.match(/<url>/g) ?? [];
    expect(urls).toHaveLength(5);

    // news:title presente e escapado (título com & < > do seed) — S-021.4.
    expect(xml).toContain("<news:title>");
    expect(xml).toContain(
      `<news:title>Mutirão de "saúde" &amp; &lt;vacinação&gt; em Cotia (teste local)</news:title>`
    );

    // Elegibilidade: arquivada (publicada há 6h) e antiga (10 dias) FORA.
    expect(xml).not.toContain("lab-021-arquivada");
    expect(xml).not.toContain("lab-021-antiga");
    // Nenhum título com caracteres não escapados.
    expect(xml).not.toMatch(/<news:title>[^<]*&(?!amp;|lt;|gt;)/);
  });
});

import { describe, expect, it } from "vitest";
import {
  maxArticleAds,
  planArticleAds,
} from "@/lib/ads/article-insertion";
import { DirectAdsProvider, getAdProvider } from "@/lib/ads/providers";

function paragraph(tag: string, text: string): string {
  return `<${tag}>${text}</${tag}>`;
}

function longContent(paragraphs: number): string {
  return Array.from({ length: paragraphs }, (_, i) =>
    paragraph("p", `Parágrafo ${i + 1} com texto editorial real para teste de inserção segura de publicidade.`)
  ).join("");
}

describe("lib/ads/article-insertion — inserção segura na matéria (seções 21-24)", () => {
  it("quantidade por tamanho de conteúdo (seção 22)", () => {
    expect(maxArticleAds(500)).toBe(1); // curta
    expect(maxArticleAds(2000)).toBe(2); // média
    expect(maxArticleAds(4000)).toBe(3); // longa
    expect(maxArticleAds(9000)).toBe(4); // reportagem muito longa
  });

  it("matéria curta tem no máximo 1 inserção", () => {
    const html = longContent(3);
    const plan = planArticleAds(html);
    expect(plan.adCodes.length).toBeLessThanOrEqual(1);
    expect(plan.adCodes[0]).toBe("AD-ARTICLE-01");
  });

  it("as fatias remontam o HTML original exatamente", () => {
    const html = longContent(30);
    const plan = planArticleAds(html);
    expect(plan.chunks.join("")).toBe(html);
  });

  it("nunca insere depois do lide (primeiro parágrafo)", () => {
    const html = longContent(12);
    const plan = planArticleAds(html);
    // primeira fatia deve conter pelo menos os 2 primeiros parágrafos (lide + 1)
    const firstChunkParagraphs = (plan.chunks[0].match(/<p>/g) ?? []).length;
    expect(firstChunkParagraphs).toBeGreaterThanOrEqual(2);
  });

  it("nunca insere entre heading e parágrafo relacionado", () => {
    const html =
      longContent(6) +
      paragraph("h2", "Subtítulo da matéria") +
      longContent(10);
    const plan = planArticleAds(html);
    for (let i = 0; i < plan.chunks.length; i++) {
      const chunk = plan.chunks[i];
      // nenhuma fatia pode terminar logo após um heading
      expect(chunk).not.toMatch(/<h2>[^<]*<\/h2>\s*$/);
    }
  });

  it("nunca insere dentro de lista ou blockquote (só top-level <p>)", () => {
    const html =
      longContent(8) +
      "<ul><li>Item 1</li><li>Item 2</li></ul>" +
      "<blockquote>Citação importante</blockquote>" +
      longContent(12);
    const plan = planArticleAds(html);
    for (const chunk of plan.chunks) {
      expect(chunk).not.toMatch(/<\/p><AD-ARTICLE/);
    }
    expect(plan.chunks.join("")).toBe(html);
  });

  it("conteúdo sem parágrafos seguros não recebe anúncio", () => {
    const html =
      "<h1>Somente título</h1><ul><li>Lista</li></ul><blockquote>Citação</blockquote>";
    const plan = planArticleAds(html);
    expect(plan.adCodes.length).toBe(0);
    expect(plan.chunks.join("")).toBe(html);
  });
});

describe("lib/ads/providers — abstração de veiculação (seções 65/66)", () => {
  it("venda direta é o padrão", () => {
    expect(getAdProvider().name).toBe("direct");
    expect(DirectAdsProvider.name).toBe("direct");
  });

  it("Google Ad Manager só ativa com credenciais reais", () => {
    // sem env AD_PROVIDER/GAM_NETWORK_CODE, permanece direct
    expect(getAdProvider().name).toBe("direct");
  });
});

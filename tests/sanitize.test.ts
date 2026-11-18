import { describe, expect, it } from "vitest";
import { sanitizeEditorialHtml, stripWidgetNoise } from "@/lib/editorial/sanitize";

describe("lib/editorial/sanitize", () => {
  it("preserva o lide com <p><strong>…</strong></p>", () => {
    const input = "<p><strong>A Raposo Tavares foi interditada na altura do km 30.</strong></p>";
    expect(sanitizeEditorialHtml(input)).toBe(input);
  });

  it("preserva a allowlist completa (p, h2, blockquote, strong, ul, li)", () => {
    const input =
      "<h2>O que aconteceu</h2><p>Texto <strong>importante</strong>.</p>" +
      "<blockquote>Declaração oficial</blockquote><ul><li>Item um</li><li>Item dois</li></ul>";
    expect(sanitizeEditorialHtml(input)).toBe(input);
  });

  it("remove <script> e seu conteúdo", () => {
    const input = '<p>Notícia</p><script>alert("xss")</script>';
    expect(sanitizeEditorialHtml(input)).toBe("<p>Notícia</p>");
  });

  it("remove atributos de evento e javascript:", () => {
    const input = '<p onclick="alert(1)">Texto</p><img src="javascript:alert(1)" />';
    const result = sanitizeEditorialHtml(input);
    expect(result).not.toContain("onclick");
    expect(result).not.toContain("javascript:");
    expect(result).not.toContain("<img");
  });

  it("descarta tags não permitidas mantendo o texto interno", () => {
    const input = "<div>texto interno</div>";
    expect(sanitizeEditorialHtml(input)).toBe("texto interno");
  });

  it("não altera o conteúdo permitido (sem formatação automática)", () => {
    const input = "<p>  Espaçamento e quebras\n  <strong>exatamente</strong> como enviados.  </p>";
    expect(sanitizeEditorialHtml(input)).toBe(input);
  });
});

describe("lib/editorial/sanitize — stripWidgetNoise (PRT 024 F2)", () => {
  it("remove parágrafo solto 'Accessibility Toolbar' (rótulo de widget raspado)", () => {
    const input =
      "<p>Ouvidoria</p><p>Accessibility Toolbar</p><p>Telefone: (11) 4616-0466</p>";
    expect(stripWidgetNoise(input)).toBe(
      "<p>Ouvidoria</p><p>Telefone: (11) 4616-0466</p>"
    );
  });

  it("remove variantes conhecidas, sem diferenciar maiúsculas", () => {
    const input =
      "<p>accessibility toolbar</p><p>Toolbar de Acessibilidade</p><p>Barra de Acessibilidade</p>";
    expect(stripWidgetNoise(input)).toBe("");
  });

  it("remove rótulo mesmo com tags internas e &nbsp;", () => {
    const input = "<p><strong>Accessibility&nbsp;Toolbar</strong></p>";
    expect(stripWidgetNoise(input)).toBe("");
  });

  it("preserva parágrafo com texto adicional (nunca descarta conteúdo jornalístico)", () => {
    const input =
      "<p>Accessibility Toolbar disponível no site da prefeitura para leitura assistida.</p>";
    expect(stripWidgetNoise(input)).toBe(input);
  });

  it("preserva parágrafos comuns ao lado do rótulo removido", () => {
    const input =
      "<p><strong>A Defesa Civil mantém o alerta.</strong></p><p>Toolbar de Acessibilidade</p><p>Mais detalhes.</p>";
    expect(stripWidgetNoise(input)).toBe(
      "<p><strong>A Defesa Civil mantém o alerta.</strong></p><p>Mais detalhes.</p>"
    );
  });

  it("não afeta a barra de acessibilidade PRÓPRIA do Portal (fora do conteúdo)", () => {
    // A barra própria é componente React (ArticleAccessibility) e nunca passa
    // por sanitização de conteúdo — este teste apenas garante que o filtro
    // não altera HTML que não seja <p> rótulo exato.
    const input = "<div role=\"group\" aria-label=\"Acessibilidade da notícia\"></div>";
    expect(stripWidgetNoise(input)).toBe(input);
  });
});

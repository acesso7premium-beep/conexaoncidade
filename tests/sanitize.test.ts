import { describe, expect, it } from "vitest";
import { sanitizeEditorialHtml } from "@/lib/editorial/sanitize";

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

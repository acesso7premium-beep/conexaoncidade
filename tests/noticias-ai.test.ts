import { describe, expect, it } from "vitest";
import { detectInput } from "@/lib/noticias-ai/detect";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { auditEditorial, shouldAutoApprove, type AuditInput } from "@/lib/editorial/audit";
import { isBlockedIp } from "@/lib/noticias-ai/ssrf";

const HTML_FIXTURE = `<!DOCTYPE html>
<html>
<head>
  <meta property="og:title" content="Prefeitura anuncia novo programa em Cotia" />
  <meta property="og:description" content="Programa atenderá 2 mil famílias." />
  <meta property="og:image" content="https://exemplo.gov.br/img/programa.jpg" />
  <meta property="og:site_name" content="Prefeitura de Cotia" />
  <meta property="article:published_time" content="2026-09-16T10:00:00-03:00" />
  <title>Notícia</title>
</head>
<body>
  <article>
    <h1>Prefeitura anuncia novo programa em Cotia</h1>
    <p><strong>O programa atenderá 2 mil famílias a partir de outubro.</strong></p>
    <p>As inscrições começam na próxima segunda-feira.</p>
    <ul><li>Cadastro pelo site oficial</li><li>Documentos necessários: RG e comprovante</li></ul>
    <img src="/img/interna.jpg" />
  </article>
</body>
</html>`;

describe("lib/noticias-ai/detect — detecção automática (seção 17)", () => {
  it("detecta URL única", () => {
    const result = detectInput("https://exemplo.gov.br/noticia/1");
    expect(result.type).toBe("url");
    expect(result.urls).toEqual(["https://exemplo.gov.br/noticia/1"]);
  });

  it("detecta lote de URLs", () => {
    const result = detectInput(
      "https://a.gov.br/1\nhttps://b.gov.br/2\nhttps://c.gov.br/3"
    );
    expect(result.type).toBe("lote");
    expect(result.urls).toHaveLength(3);
  });

  it("detecta JSON válido", () => {
    const result = detectInput('{"noticias": []}');
    expect(result.type).toBe("json");
  });

  it("detecta texto comum", () => {
    const result = detectInput("A Prefeitura de Cotia informa que…");
    expect(result.type).toBe("texto");
  });

  it("detecta vazio", () => {
    expect(detectInput("   ").type).toBe("vazio");
  });
});

describe("lib/noticias-ai/extract — extração de URL (seção 18)", () => {
  it("extrai título, data original, conteúdo, imagem e OG", () => {
    const extracted = extractFromHtml(HTML_FIXTURE, "https://exemplo.gov.br/noticia/1");
    expect(extracted.title).toBe("Prefeitura anuncia novo programa em Cotia");
    expect(extracted.originalPublishedAt).toBe(
      new Date("2026-09-16T10:00:00-03:00").toISOString()
    );
    expect(extracted.siteName).toBe("Prefeitura de Cotia");
    expect(extracted.imageUrl).toBe("https://exemplo.gov.br/img/programa.jpg");
    // Listas preservadas (seção 40)
    expect(extracted.contentHtml).toContain("<ul>");
    expect(extracted.contentHtml).toContain("Documentos necessários");
    // Lide presente
    expect(extracted.contentHtml).toContain("2 mil famílias");
  });

  it("não inventa informação ausente", () => {
    const extracted = extractFromHtml("<html><body><p>Texto.</p></body></html>", "https://x.com/1");
    expect(extracted.title).toBeNull();
    expect(extracted.originalPublishedAt).toBeNull();
    expect(extracted.imageUrl).toBeNull();
  });
});

describe("lib/noticias-ai/ssrf — proteção de destino (seção 63)", () => {
  it("bloqueia endereços privados", () => {
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("10.0.0.5")).toBe(true);
    expect(isBlockedIp("192.168.1.10")).toBe(true);
    expect(isBlockedIp("169.254.169.254")).toBe(true);
    expect(isBlockedIp("::1")).toBe(true);
    expect(isBlockedIp("fd00::1")).toBe(true);
  });

  it("permite endereços públicos", () => {
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("200.147.0.1")).toBe(false);
  });
});

describe("lib/editorial/audit — cenários críticos (seções 36/71)", () => {
  const base: AuditInput = {
    hasSource: true,
    originalPublishedAt: "2026-09-16T10:00:00-03:00",
    title: "Prefeitura anuncia novo programa em Cotia",
    content: "<p><strong>Lide completo da matéria.</strong></p><p>Corpo.</p>",
    originalLength: null,
    imageBelongsToArticle: true,
    hasImage: true,
    categoryValid: true,
    tags: ["cotia", "prefeitura", "programa"],
    seoMetaDescription: "Descrição curta.",
    seoMetaTitle: "Título SEO",
    htmlHasScript: false,
    duplicate: false,
    excerpt: "Resumo.",
  };

  it("Cenário A — fonte confiável com tudo certo: auditoria perfeita → publicável", () => {
    const audit = auditEditorial(base);
    expect(audit.approved).toBe(true);
    expect(audit.perfect).toBe(true);
    expect(shouldAutoApprove("autoaprovada", audit)).toBe(true);
  });

  it("Cenário B — data não encontrada: NÃO publicar", () => {
    const audit = auditEditorial({ ...base, originalPublishedAt: null });
    expect(audit.approved).toBe(false);
    expect(audit.items.find((i) => i.rule === "Data original")?.verdict).toBe("erro_critico");
    expect(shouldAutoApprove("autoaprovada", audit)).toBe(false);
  });

  it("Cenário C — imagem suspeita (não pertence à notícia): NÃO publicar", () => {
    const audit = auditEditorial({ ...base, imageBelongsToArticle: false });
    expect(audit.approved).toBe(false);
    expect(shouldAutoApprove("autoaprovada", audit)).toBe(false);
  });

  it("Cenário D — duplicidade: NÃO publicar", () => {
    const audit = auditEditorial({ ...base, duplicate: true });
    expect(audit.approved).toBe(false);
    expect(shouldAutoApprove("autoaprovada", audit)).toBe(false);
  });

  it("Cenário E — fonte MANUAL nunca publica sozinha, mesmo com auditoria perfeita", () => {
    const audit = auditEditorial(base);
    expect(shouldAutoApprove("manual", audit)).toBe(false);
  });

  it("SUPERVISIONADA publica apenas com auditoria perfeita (zero alertas)", () => {
    const perfect = auditEditorial(base);
    const withAlert = auditEditorial({ ...base, tags: [] }); // alerta de tags
    expect(shouldAutoApprove("supervisionada", perfect)).toBe(true);
    expect(shouldAutoApprove("supervisionada", withAlert)).toBe(false);
  });

  it("tamanho fora de 95-105% vira alerta (nunca resumir para caber — seção 39)", () => {
    const content = "<p><strong>Lide.</strong></p>" + "<p>" + "x".repeat(400) + "</p>";
    const audit = auditEditorial({
      ...base,
      content,
      originalLength: 50, // 400 vs 50 → alerta de tamanho
    });
    const sizeRule = audit.items.find((i) => i.rule === "Tamanho editorial");
    expect(sizeRule?.verdict).toBe("alerta");
  });

  it("não inventa para passar: data ausente vira erro crítico, nunca valor inventado", () => {
    const audit = auditEditorial({ ...base, originalPublishedAt: null });
    const dateRule = audit.items.find((i) => i.rule === "Data original");
    expect(dateRule?.verdict).toBe("erro_critico");
    expect(dateRule?.message).toContain("nunca usar a data de importação");
  });
});

import { describe, expect, it } from "vitest";
import { validateNewsImportPayload } from "@/lib/editorial/validate";

const validItem = {
  categoria: "Mobilidade",
  titulo: "Chuva fecha avenida em Cotia",
  slug: "chuva-fecha-avenida-cotia",
  subtitulo: "Defesa Civil emite alerta para a região",
  chapeu: "Mobilidade",
  resumo: "Resumo técnico da matéria.",
  conteudo: "<p><strong>Lide da matéria.</strong></p><p>Corpo.</p>",
  fonte: "Prefeitura de Cotia",
  imagem: {
    hero: "https://cdn.exemplo.com/img/hero.jpg",
    og: "https://cdn.exemplo.com/img/og.jpg",
    card: "https://cdn.exemplo.com/img/card.jpg",
    alt: "Avenida alagada em Cotia",
    credito: "Divulgação",
    galeria: [],
  },
  tags: ["chuva", "cotia"],
  seo: {
    meta_titulo: "Chuva fecha avenida em Cotia | Conexão na Cidade",
    meta_descricao: "Defesa Civil emite alerta para a região.",
  },
  destaque: "none",
  generateWebStory: true,
};

describe("lib/editorial/validate (formato JSON da seção 32)", () => {
  it("aceita payload completo e válido", () => {
    const result = validateNewsImportPayload({ noticias: [validItem] });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejeita payload sem a chave noticias", () => {
    const result = validateNewsImportPayload({});
    expect(result.ok).toBe(false);
    expect(result.errors[0].path).toBe("noticias");
  });

  it("rejeita lista vazia", () => {
    const result = validateNewsImportPayload({ noticias: [] });
    expect(result.ok).toBe(false);
  });

  it("exige titulo, slug e conteudo", () => {
    const result = validateNewsImportPayload({ noticias: [{}] });
    const paths = result.errors.map((e) => e.path);
    expect(paths).toContain("noticias[0].titulo");
    expect(paths).toContain("noticias[0].slug");
    expect(paths).toContain("noticias[0].conteudo");
  });

  it("rejeita slug com maiúsculas, espaços ou acentos", () => {
    const bad = ["Chuva em Cotia", "CHUVA", "chuva_em_cotia", "chuvas na avenida"];
    for (const slug of bad) {
      const result = validateNewsImportPayload({
        noticias: [{ ...validItem, slug }],
      });
      expect(result.ok).toBe(false);
    }
  });

  it("rejeita destaque fora do enum", () => {
    const result = validateNewsImportPayload({
      noticias: [{ ...validItem, destaque: "superdestaque" }],
    });
    expect(result.ok).toBe(false);
    expect(result.errors[0].path).toBe("noticias[0].destaque");
  });

  it("detecta slug duplicado no mesmo lote", () => {
    const result = validateNewsImportPayload({
      noticias: [validItem, { ...validItem, titulo: "Outra matéria" }],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("duplicado"))).toBe(true);
  });

  it("rejeita tags que não sejam lista de textos", () => {
    const result = validateNewsImportPayload({
      noticias: [{ ...validItem, tags: "chuva" }],
    });
    expect(result.ok).toBe(false);
    expect(result.errors[0].path).toBe("noticias[0].tags");
  });
});

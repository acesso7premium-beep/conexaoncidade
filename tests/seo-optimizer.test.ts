import { describe, expect, it } from "vitest";
import {
  buildInternalLinkSuggestions,
  buildSeoDescription,
  buildSeoTitle,
  buildSummaryPoints,
  computeSeoPatch,
  isSeoComplete,
  seoMissingFields,
  truncateAtWord,
  type SeoSource,
} from "@/lib/seo/optimizer";

const CORPO = `<p>Primeira frase do lead com informação factual suficiente para o resumo objetivo da matéria.</p><p>Segunda frase do corpo continua o relato com mais detalhes verificáveis do acontecimento na cidade de Cotia.</p><p>Terceira frase explica o contexto e o que muda para o morador da região a partir de agora no dia a dia.</p>`;

function fonte(over: Partial<SeoSource> = {}): SeoSource {
  return {
    title: "Prefeitura anuncia novo serviço de atendimento ao cidadão em Cotia",
    subtitle: "Unidade começa a funcionar na próxima semana com agendamento online",
    summaryPoints: null,
    content: CORPO,
    seoMetaTitle: null,
    seoMetaDescription: null,
    imageAlt: null,
    imageHero: "/uploads/imagem-hero.jpg",
    ...over,
  };
}

describe("truncateAtWord", () => {
  it("mantém texto curto intacto", () => {
    expect(truncateAtWord("Título curto", 65)).toBe("Título curto");
  });
  it("corta em limite de palavra sem quebrar palavra", () => {
    const out = truncateAtWord("a".repeat(60) + " palavra longa demais", 65);
    expect(out.length).toBeLessThanOrEqual(66);
    expect(out.endsWith("…")).toBe(true);
    expect(out.includes("palavra")).toBe(false);
  });
});

describe("buildSeoTitle", () => {
  it("usa o título real e trunca em limite de palavra", () => {
    const t = buildSeoTitle(fonte().title!);
    expect(t.startsWith("Prefeitura anuncia novo serviço")).toBe(true);
    expect(t.length).toBeLessThanOrEqual(66);
  });
});

describe("buildSeoDescription", () => {
  it("prefere o subtítulo editorial", () => {
    expect(buildSeoDescription(fonte())).toBe(fonte().subtitle);
  });
  it("cai para o EM RESUMO quando não há subtítulo", () => {
    const s = fonte({ subtitle: null, summaryPoints: ["Ponto um real da matéria.", "Ponto dois real."] });
    expect(buildSeoDescription(s)).toBe("Ponto um real da matéria. Ponto dois real.");
  });
  it("cai para o primeiro parágrafo quando não há subtítulo nem resumo", () => {
    const s = fonte({ subtitle: null, summaryPoints: [] });
    const desc = buildSeoDescription(s)!;
    expect(desc.startsWith("Primeira frase do lead")).toBe(true);
    expect(desc.length).toBeLessThanOrEqual(156);
  });
  it("retorna null quando não há nenhuma fonte real", () => {
    const s = fonte({ subtitle: null, summaryPoints: [], content: null });
    expect(buildSeoDescription(s)).toBeNull();
  });
});

describe("buildSummaryPoints", () => {
  it("extrai frases reais do corpo (máx. 5), ignorando fragmentos curtos", () => {
    const html = `<p>Curto.</p><p>${"Frase substantiva número um com conteúdo real da matéria e mais detalhes. ".repeat(1)}</p><p>Frase substantiva número dois com conteúdo real da matéria e mais detalhes.</p>`;
    const points = buildSummaryPoints(html);
    expect(points.length).toBeGreaterThanOrEqual(1);
    expect(points.length).toBeLessThanOrEqual(5);
    expect(points.some((p) => p === "Curto.")).toBe(false);
  });
  it("trunca pontos em limite de palavra", () => {
    const long = "Palavra " + "x".repeat(200) + ".";
    const points = buildSummaryPoints(`<p>${long}</p>`);
    expect(points[0].length).toBeLessThanOrEqual(161);
    expect(points[0].endsWith("…")).toBe(true);
  });
  it("retorna [] para corpo vazio", () => {
    expect(buildSummaryPoints("")).toEqual([]);
  });
});

describe("computeSeoPatch (idempotência e preservação)", () => {
  it("preenche apenas os campos vazios, sem tocar título/conteúdo", () => {
    const patch = computeSeoPatch(fonte())!;
    expect(patch.seoMetaTitle).toBeTruthy();
    expect(patch.seoMetaDescription).toBeTruthy();
    expect(patch.summaryPoints?.length).toBeGreaterThan(0);
    expect(patch.imageAlt).toBeTruthy();
    expect(Object.keys(patch).sort()).toEqual([
      "imageAlt",
      "seoMetaDescription",
      "seoMetaTitle",
      "summaryPoints",
    ]);
  });
  it("não sobrescreve campos SEO já preenchidos", () => {
    const patch = computeSeoPatch(
      fonte({
        seoMetaTitle: "Título SEO manual do editor",
        seoMetaDescription: "Descrição manual do editor",
        summaryPoints: ["Resumo manual."],
        imageAlt: "Alt manual",
      })
    );
    expect(patch).toBeNull();
  });
  it("é idempotente: segunda passada não altera nada", () => {
    const first = computeSeoPatch(fonte())!;
    const aplicado: SeoSource = fonte({
      seoMetaTitle: first.seoMetaTitle ?? null,
      seoMetaDescription: first.seoMetaDescription ?? null,
      summaryPoints: first.summaryPoints ?? null,
      imageAlt: first.imageAlt ?? null,
    });
    expect(computeSeoPatch(aplicado)).toBeNull();
    expect(isSeoComplete(aplicado)).toBe(true);
  });
  it("não gera alt sem imagem hero", () => {
    const patch = computeSeoPatch(fonte({ imageHero: null }))!;
    expect(patch.imageAlt).toBeUndefined();
  });
  it("sem título não gera título SEO", () => {
    const patch = computeSeoPatch(fonte({ title: null }))!;
    expect(patch.seoMetaTitle).toBeUndefined();
  });
});

describe("diagnóstico §5", () => {
  it("lista exatamente os campos pendentes", () => {
    const s = fonte({ seoMetaTitle: "ok" });
    expect(seoMissingFields(s).sort()).toEqual([
      "image_alt",
      "seo_meta_descricao",
      "summary_points",
    ]);
    expect(isSeoComplete(fonte())).toBe(false);
  });
});

describe("buildInternalLinkSuggestions (apenas sugestão, nunca grava)", () => {
  const current = {
    categoryName: "Saúde",
    cityName: "Cotia",
    contentText: "Mutirão de saúde oferece vacinação contra gripe para moradores de Cotia na UBS central.",
  };
  const candidates = [
    { articleId: "a1", slug: "ubs-cotia", title: "UBS Central de Cotia amplia horário de atendimento", categoryName: "Saúde", cityName: "Cotia" },
    { articleId: "a2", slug: "vacinacao", title: "Campanha de vacinação contra gripe começa na região", categoryName: "Saúde", cityName: "Itapevi" },
    { articleId: "a3", slug: "futebol", title: "Time de futebol vence campeonato amador", categoryName: "Esportes", cityName: "Cotia" },
    { articleId: "a4", slug: "outra", title: "Evento cultural reúne artistas", categoryName: "Cultura", cityName: "Osasco" },
  ];
  it("prioriza mesma editoria + cidade e termos em comum", () => {
    const sugs = buildInternalLinkSuggestions({ current, candidates });
    expect(sugs.length).toBeLessThanOrEqual(3);
    expect(sugs[0].articleId).toBe("a1"); // editoria + cidade + termos
    expect(sugs.some((s) => s.reason.includes("mesma editoria"))).toBe(true);
  });
  it("filtra candidatos sem relação", () => {
    const sugs = buildInternalLinkSuggestions({
      current: { ...current, contentText: "Futebol amador movimenta o fim de semana." },
      candidates,
    });
    expect(sugs.map((s) => s.articleId)).not.toContain("a4");
  });
});

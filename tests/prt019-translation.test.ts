import { afterEach, describe, expect, it, vi } from "vitest";
import { translateArticle } from "@/lib/services/translation";

/**
 * PRT 019 · MÓDULO F — tradução integral pt/en/es.
 * Homologação LOCAL sem chave viva (decisão do operador 16/11: teste
 * vivo fica para o Gate E, onde a DEEPSEEK_API_KEY já existe no
 * .env.production da VPS). Aqui o fetch é mockado: prompt, parsing,
 * sanitização, erros e limites — sem chamada de rede nem credencial.
 */

const FAKE_KEY = "sk-teste-local-nunca-real";

const ARTICLE = {
  title: "Prefeitura entrega 3 novas escolas em Cotia",
  subtitle: "Investimento de R$ 12 milhões beneficia 1.200 alunos",
  summary: "Resumo da matéria com fatos e números.",
  content: "<p>Lide com <strong>fatos</strong>.</p><h2>Detalhes</h2><ul><li>Item 1</li></ul>",
};

function mockFetchJson(content: string, ok = true, status = 200) {
  let capturedBody = "";
  const fn = vi.fn(async (_url: unknown, init?: { body?: string }) => {
    capturedBody = init?.body ?? "";
    return {
      ok,
      status,
      json: async () => ({ choices: [{ message: { content } }] }),
    };
  });
  vi.stubGlobal("fetch", fn);
  return { fn, getBody: () => capturedBody };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.DEEPSEEK_API_KEY;
});

describe("PRT 019 · MÓDULO F — translateArticle (fetch mockado)", () => {
  it("EN: traduz e monta slug en-", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson(JSON.stringify({
      title: "City Hall delivers 3 new schools in Cotia",
      subtitle: "R$ 12 million investment benefits 1,200 students",
      summary: null,
      content: "<p>Lead with <strong>facts</strong>.</p><h2>Details</h2>",
      seo_title: "SEO title",
      seo_description: "SEO description",
      slug: "ignored-by-code",
    }));
    const out = await translateArticle("en", ARTICLE, "prefeitura-entrega-3-novas-escolas");
    expect(out.title).toBe("City Hall delivers 3 new schools in Cotia");
    expect(out.subtitle).toBe("R$ 12 million investment benefits 1,200 students");
    expect(out.summary).toBeNull();
    expect(out.content).toContain("<strong>facts</strong>");
    expect(out.slug).toBe("en-prefeitura-entrega-3-novas-escolas");
  });

  it("ES: slug es- e prompt no idioma espanhol", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    const { getBody } = mockFetchJson(JSON.stringify({
      title: "Alcaldía entrega 3 nuevas escuelas en Cotia",
      subtitle: null,
      summary: "Resumen.",
      content: "<p>Contenido</p>",
      seo_title: null,
      seo_description: null,
    }));
    const out = await translateArticle("es", ARTICLE, "prefeitura-entrega-3-novas-escolas");
    expect(out.slug).toBe("es-prefeitura-entrega-3-novas-escolas");
    const body = JSON.parse(getBody());
    expect(body.messages[1].content).toContain("Idioma: espanhol");
    expect(body.messages[1].content).toContain("Prefeitura entrega 3 novas escolas em Cotia");
    expect(body.messages[0].content).toContain("NUNCA altere fatos");
    expect(body.model).toBe("deepseek-chat");
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("Sem chave configurada → erro claro, sem chamada de rede", async () => {
    const fn = vi.fn();
    vi.stubGlobal("fetch", fn);
    await expect(translateArticle("en", ARTICLE, "x")).rejects.toThrow(
      "DEEPSEEK_API_KEY não configurada"
    );
    expect(fn).not.toHaveBeenCalled();
  });

  it("HTTP 500 → erro com status", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson("", false, 500);
    await expect(translateArticle("en", ARTICLE, "x")).rejects.toThrow("respondeu 500");
  });

  it("Resposta sem JSON → erro claro", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson("texto sem json nenhum");
    await expect(translateArticle("en", ARTICLE, "x")).rejects.toThrow("sem JSON");
  });

  it("JSON entre prosa é extraído (primeiro { até último })", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson('Aqui está: {"title":"T","content":"<p>ok</p>"} fim');
    const out = await translateArticle("en", ARTICLE, "x");
    expect(out.title).toBe("T");
    expect(out.content).toBe("<p>ok</p>");
  });

  it("Sem título no JSON → erro", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson(JSON.stringify({ content: "<p>sem título</p>" }));
    await expect(translateArticle("en", ARTICLE, "x")).rejects.toThrow("sem título");
  });

  it("Sanitização: scripts/estilos/tags fora do padrão removidos; on* neutralizado", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson(JSON.stringify({
      title: "T",
      content:
        '<p>ok</p><script>alert(1)</script><style>body{}</style><div>fora</div>' +
        '<img src=x onerror="alert(2)"/><p onmouseover="x">com atributo</p>' +
        '<a href="javascript:alert(3)">link</a>',
    }));
    const out = await translateArticle("en", ARTICLE, "x");
    expect(out.content).not.toMatch(/<script|<style|<div|<img/i);
    expect(out.content).toContain("<p>ok</p>");
    expect(out.content).not.toContain('onmouseover="x"');
    expect(out.content).not.toContain("javascript:");
  });

  it("seo_title/seo_description respeitam limites 60/160", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson(JSON.stringify({
      title: "T",
      content: "<p>x</p>",
      seo_title: "a".repeat(90),
      seo_description: "b".repeat(200),
    }));
    const out = await translateArticle("en", ARTICLE, "x");
    expect(out.seo_title).toHaveLength(60);
    expect(out.seo_description).toHaveLength(160);
  });

  it("EN sem slugBase válido não gera slug vazio", async () => {
    process.env.DEEPSEEK_API_KEY = FAKE_KEY;
    mockFetchJson(JSON.stringify({ title: "T", content: "<p>x</p>" }));
    const out = await translateArticle("en", ARTICLE, "");
    expect(out.slug).toBe("en-");
  });
});

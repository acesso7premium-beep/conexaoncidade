import { describe, expect, it } from "vitest";
import {
  DEFAULT_LINK_EXCLUDE,
  MUNICIPAL_BLOCKED,
  MUNICIPAL_CONNECTORS,
  buildReferenceContent,
  ensureMunicipalSources,
  extractListingItems,
  specForUrl,
} from "@/lib/municipal/connector";

describe("lib/municipal/connector — registro G1 (PRT 024 FASE G)", () => {
  it("registra exatamente os 10 conectores homologados na auditoria", () => {
    expect(MUNICIPAL_CONNECTORS).toHaveLength(10);
    const cities = MUNICIPAL_CONNECTORS.map((c) => c.citySlug);
    expect(cities).toEqual(
      expect.arrayContaining([
        "itapevi",
        "vargem-grande-paulista",
        "sao-roque",
        "ibiuna",
        "embu-guacu",
        "embu-das-artes",
        "sao-lourenco-da-serra",
        "osasco",
        "carapicuiba",
        "barueri",
      ])
    );
  });

  it("cada conector tem nome real da fonte, cidade e nota de auditoria", () => {
    for (const spec of MUNICIPAL_CONNECTORS) {
      expect(spec.sourceName.length).toBeGreaterThan(3);
      expect(spec.cityName.length).toBeGreaterThan(2);
      expect(spec.note).toContain("G1:");
      expect(spec.urls.length).toBeGreaterThan(0);
    }
  });

  it("URLs primárias são únicas e válidas", () => {
    const urls = MUNICIPAL_CONNECTORS.map((c) => c.urls[0]);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(() => new URL(url)).not.toThrow();
  });

  it("conectores html têm linkPattern; rss não precisam", () => {
    for (const spec of MUNICIPAL_CONNECTORS) {
      if (spec.kind === "html") expect(spec.linkPattern).toBeTruthy();
    }
    const rss = MUNICIPAL_CONNECTORS.filter((c) => c.kind === "rss");
    expect(rss.length).toBe(7);
  });

  it("municípios bloqueados registrados honestamente (3, com motivo)", () => {
    expect(MUNICIPAL_BLOCKED).toHaveLength(3);
    expect(MUNICIPAL_BLOCKED.map((b) => b.citySlug)).toEqual(
      expect.arrayContaining(["itapecerica-da-serra", "sao-paulo", "jandira"])
    );
    for (const blocked of MUNICIPAL_BLOCKED) {
      expect(blocked.reason.length).toBeGreaterThan(20);
    }
  });

  it("specForUrl encontra o conector (ignorando barra final)", () => {
    expect(specForUrl("https://osasco.sp.gov.br/feed/")).toBeTruthy();
    expect(specForUrl("https://osasco.sp.gov.br/feed")).toBeTruthy();
    expect(specForUrl("https://exemplo-inventado.invalid/feed/")).toBeUndefined();
  });

  it("DEFAULT_LINK_EXCLUDE rejeita paginação e utilitários", () => {
    const re = new RegExp(DEFAULT_LINK_EXCLUDE, "i");
    for (const t of ["1", "12", "Mais", "Ver todas", "Veja mais", "Próxima", "Anterior", "…", ">>"]) {
      expect(re.test(t), `deveria excluir "${t}"`).toBe(true);
    }
    expect(re.test("Prefeitura anuncia novo programa")).toBe(false);
  });
});

describe("lib/municipal/connector — extractListingItems (conectores html)", () => {
  it("VGP: links relativos noticia/<slug> são extraídos e absolutizados", () => {
    const html = `
      <main>
        <a href="noticia/exemplo-um-de-teste" class="card">Notícia exemplo um</a>
        <a href="/">Início</a>
        <a href="noticia/exemplo-dois-de-teste"><span>Notícia exemplo dois</span></a>
        <a href="noticia/exemplo-um-de-teste">Duplicada</a>
        <a href="#">1</a>
        <a href="?pagina=2">Mais</a>
        <a href="https://outro-site.invalid/noticia/fora">Fora do padrão</a>
      </main>`;
    const items = extractListingItems(html, "https://www.vargemgrandepaulista.sp.gov.br/noticias", {
      linkPattern: "^(?:/)?noticia/[a-z0-9-]+",
    });
    expect(items.map((i) => i.url)).toEqual([
      "https://www.vargemgrandepaulista.sp.gov.br/noticia/exemplo-um-de-teste",
      "https://www.vargemgrandepaulista.sp.gov.br/noticia/exemplo-dois-de-teste",
    ]);
    expect(items[0].title).toBe("Notícia exemplo um");
    expect(items[0].publishedAt).toBeNull(); // honesto: listagem não expõe data
  });

  it("São Roque: exige categoria + slug; páginas de categoria são ignoradas", () => {
    const html = `
      <a href="/noticias/cultura/exemplo-teste-cultura">Exemplo de teste cultura</a>
      <a href="/noticias/cultura">Cultura (categoria)</a>
      <a href="/noticias">Todas</a>
      <a href="/portal/noticias">Portal antigo</a>`;
    const items = extractListingItems(html, "https://www.saoroque.sp.gov.br/noticias", {
      linkPattern: "^/noticias/[a-z0-9-]+/[a-z0-9-]+",
    });
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe("https://www.saoroque.sp.gov.br/noticias/cultura/exemplo-teste-cultura");
  });

  it("Carapicuíba: padrão numérico /portal/noticias/0/3/<id>/<slug>", () => {
    const html = `
      <a href="/portal/noticias/0/3/11353/exemplo-teste-carapicuiba">Exemplo teste Carapicuíba</a>
      <a href="/portal/noticias/0/3/11354/outro-exemplo-teste">Outro exemplo teste</a>
      <a href="/portal/noticias">Listagem</a>
      <a href="/modulos/noticias/p_noticias.css">CSS</a>`;
    const items = extractListingItems(html, "https://www.carapicuiba.sp.gov.br/portal/noticias", {
      linkPattern: "^/portal/noticias/0/3/[0-9]+/[a-z0-9-]+",
    });
    expect(items.map((i) => i.title)).toEqual([
      "Exemplo teste Carapicuíba",
      "Outro exemplo teste",
    ]);
  });

  it("título vazio ou só utilitário é descartado; limite de 30 itens", () => {
    const links = Array.from(
      { length: 35 },
      (_, i) => `<a href="noticia/item-teste-${i}">Item ${i}</a>`
    ).join("");
    const html = `${links}<a href="noticia/x"><img alt="sem texto"></a>`;
    const items = extractListingItems(html, "https://exemplo.local/noticias", {
      linkPattern: "^(?:/)?noticia/[a-z0-9-]+",
    });
    expect(items).toHaveLength(30);
  });

  it("sem linkPattern, nenhum item é extraído (fail-closed)", () => {
    const html = `<a href="noticia/x">Algo</a>`;
    expect(extractListingItems(html, "https://exemplo.local", {})).toEqual([]);
  });
});

describe("lib/municipal/connector — buildReferenceContent (modo referencia §11)", () => {
  it("monta resumo permitido com fonte e indicação de link original", () => {
    const content = buildReferenceContent({
      excerpt: "Resumo oficial de divulgação.\nSegundo parágrafo do resumo.",
      sourceName: "Prefeitura de Osasco",
    });
    expect(content).toContain("<p>Resumo oficial de divulgação.</p>");
    expect(content).toContain("<p>Segundo parágrafo do resumo.</p>");
    expect(content).toContain("Prefeitura de Osasco");
    expect(content).toContain("link original");
  });

  it("sem resumo, mantém apenas a indicação honesta da fonte", () => {
    const content = buildReferenceContent({ excerpt: null, sourceName: null });
    expect(content).toContain("site oficial do município");
    expect(content).not.toContain("<p></p>");
  });

  it("não extrai nem inventa conteúdo integral (modo referencia é por design)", () => {
    const content = buildReferenceContent({ excerpt: "Resumo curto.", sourceName: "Fonte X" });
    expect(content).not.toContain("A matéria completa foi republicada");
  });
});

describe("lib/municipal/connector — ensureMunicipalSources", () => {
  it("sem banco disponível retorna zeros (fail-closed)", async () => {
    // Em ambiente de teste unitário o DATABASE_URL não está configurado;
    // a função nunca deve lançar — apenas reportar zero.
    const result = await ensureMunicipalSources();
    expect(result).toEqual({ created: 0, existing: 0 });
  });
});

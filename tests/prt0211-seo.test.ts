import { describe, expect, it } from "vitest";
import { buildMetadata, newsArticleJsonLd } from "@/lib/seo";
import { siteConfig } from "@/lib/config";
import { escapeXml, newsSitemapUrlXml } from "@/app/news-sitemap.xml/route";
import robots from "@/app/robots";

/**
 * PRT 021.1 · GATES B1 + C — testes unitários puros (sem banco):
 * OG institucional, JSON-LD NewsArticle, news-sitemap (news:title/escape),
 * robots.txt Disallow.
 */

const T = {
  title: "Notícia de teste",
  slug: "noticia-de-teste",
  subtitle: "Linha fina",
  chapeu: "Saúde",
  publishedAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T14:30:00.000Z",
};

describe("PRT 021.1 · buildMetadata — OG institucional (S-021.8)", () => {
  it("usa a imagem real da página quando existe (prioridade preservada)", () => {
    const meta = buildMetadata({ path: "/noticia/x", image: "https://exemplo.com/foto.jpg" });
    const og = meta.openGraph as { images?: { url: string }[] };
    expect(og.images?.[0]?.url).toBe("https://exemplo.com/foto.jpg");
  });

  it("aplica a imagem institucional padrão quando não há imagem própria", () => {
    const meta = buildMetadata({ path: "/" });
    const og = meta.openGraph as { images?: { url: string; width: number; height: number }[] };
    expect(og.images?.[0]?.url).toBe(`${siteConfig.url}${siteConfig.ogImageDefault}`);
    expect(og.images?.[0]?.width).toBe(1200);
    expect(og.images?.[0]?.height).toBe(630);
  });

  it("twitter card grande sempre que há imagem (real ou institucional)", () => {
    const comImagem = buildMetadata({ path: "/", image: "https://exemplo.com/foto.jpg" });
    const semImagem = buildMetadata({ path: "/" });
    expect((comImagem.twitter as { card: string }).card).toBe("summary_large_image");
    expect((semImagem.twitter as { card: string }).card).toBe("summary_large_image");
  });

  it("canonical aponta para o domínio configurado + caminho", () => {
    const meta = buildMetadata({ path: "/ultimas" });
    const alternates = meta.alternates as { canonical: string };
    expect(alternates.canonical).toBe(`${siteConfig.url}/ultimas`);
  });
});

describe("PRT 021.1 · newsArticleJsonLd — Gate C", () => {
  it("inclui mainEntityOfPage, inLanguage e publisher com logo", () => {
    const ld = newsArticleJsonLd({
      slug: T.slug,
      title: T.title,
      subtitle: T.subtitle,
      chapeu: T.chapeu,
      image: "https://exemplo.com/foto.jpg",
      imageAlt: "Legenda real",
      publishedAt: T.publishedAt,
      updatedAt: T.updatedAt,
      authorName: "Autor Real",
    }) as Record<string, unknown>;
    expect(ld.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": `${siteConfig.url}/noticia/${T.slug}`,
    });
    expect(ld.inLanguage).toBe("pt-BR");
    expect(ld.url).toBe(`${siteConfig.url}/noticia/${T.slug}`);
    expect(ld.datePublished).toBe(T.publishedAt);
    expect(ld.dateModified).toBe(T.updatedAt);
    const publisher = ld.publisher as Record<string, unknown>;
    expect(publisher["@type"]).toBe("NewsMediaOrganization");
    expect(publisher.logo).toEqual({
      "@type": "ImageObject",
      url: `${siteConfig.url}/icon.png`,
    });
  });

  it("autor SOMENTE quando existe autor real — nunca inventado", () => {
    const comAutor = newsArticleJsonLd({
      slug: T.slug,
      title: T.title,
      publishedAt: T.publishedAt,
      authorName: "Autor Real",
    }) as Record<string, unknown>;
    expect(comAutor.author).toEqual({ "@type": "Person", name: "Autor Real" });

    const semAutor = newsArticleJsonLd({
      slug: T.slug,
      title: T.title,
      publishedAt: T.publishedAt,
    }) as Record<string, unknown>;
    expect(semAutor.author).toBeUndefined();
  });

  it("dateModified somente quando há atualização real", () => {
    const sem = newsArticleJsonLd({
      slug: T.slug,
      title: T.title,
      publishedAt: T.publishedAt,
    }) as Record<string, unknown>;
    expect(sem.dateModified).toBeUndefined();
  });
});

describe("PRT 021.1 · news-sitemap — news:title + escape (S-021.4)", () => {
  it("escapeXml escapa & < > (obrigatório em XML)", () => {
    expect(escapeXml(`Mutirão de "saúde" & <vacinação>`)).toBe(
      `Mutirão de "saúde" &amp; &lt;vacinação&gt;`
    );
  });

  it("monta <url> com news:title real escapado e publicação coerente", () => {
    const xml = newsSitemapUrlXml({
      slug: "mutirao-saude",
      title: `Mutirão de "saúde" & <vacinação>`,
      publishedAt: new Date("2026-11-16T09:00:00.000Z"),
      updatedAt: null,
    });
    expect(xml).toContain(`<loc>${siteConfig.url}/noticia/mutirao-saude</loc>`);
    expect(xml).toContain("<news:publication_date>2026-11-16</news:publication_date>");
    expect(xml).toContain(
      `<news:title>Mutirão de "saúde" &amp; &lt;vacinação&gt;</news:title>`
    );
    expect(xml).not.toContain("<news:title>Mutirão de \"saúde\" & <vacinação></news:title>");
    expect(xml).toContain(`<news:name>${siteConfig.name}</news:name>`);
    expect(xml).toContain("<news:language>pt-BR</news:language>");
  });
});

describe("PRT 021.1 · robots.txt — Disallow (S-021.6)", () => {
  it("bloqueia superfícies administrativas/auth/api/rastreio e mantém o resto público", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const rule = rules[0] as { userAgent: string; allow: string; disallow?: string[] };
    expect(rule.userAgent).toBe("*");
    expect(rule.allow).toBe("/");
    for (const path of ["/redacao/", "/conta/", "/api/", "/ads/click/"]) {
      expect(rule.disallow).toContain(path);
    }
    // Páginas públicas NUNCA bloqueadas (robots não é segurança).
    for (const path of ["/", "/noticia/", "/categoria/", "/minha-conexao/"]) {
      expect(rule.disallow).not.toContain(path);
    }
    expect(result.sitemap).toEqual([
      `${siteConfig.url}/sitemap.xml`,
      `${siteConfig.url}/sitemap-municipios.xml`,
    ]);
  });
});

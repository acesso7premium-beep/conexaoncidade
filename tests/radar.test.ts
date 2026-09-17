import { describe, expect, it } from "vitest";
import {
  contentHash,
  normalizeTitle,
  parseFeed,
} from "@/lib/radar/parser";
import { titleSimilarity } from "@/lib/radar/duplicates";

const RSS_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Prefeitura de Cotia — Notícias</title>
    <link>https://exemplo.gov.br</link>
    <description>Feed oficial</description>
    <item>
      <title>Prefeitura anuncia obras na Raposo Tavares</title>
      <link>https://exemplo.gov.br/noticia/obras-raposo</link>
      <description><![CDATA[<p>As obras começam <strong>segunda-feira</strong>.</p>]]></description>
      <pubDate>Tue, 16 Sep 2026 10:30:00 -0300</pubDate>
      <enclosure url="https://exemplo.gov.br/img/obra.jpg" type="image/jpeg" />
    </item>
    <item>
      <title>Vacinação abre novos postos</title>
      <link>https://exemplo.gov.br/noticia/vacinacao</link>
      <pubDate>Wed, 17 Sep 2026 08:00:00 -0300</pubDate>
    </item>
  </channel>
</rss>`;

const ATOM_SAMPLE = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Exemplo Atom</title>
  <entry>
    <title>Alerta de chuva na região</title>
    <link href="https://exemplo.gov.br/alerta-chuva" />
    <summary>Defesa Civil emite alerta para a região.</summary>
    <published>2026-09-16T14:00:00-03:00</published>
  </entry>
</feed>`;

describe("lib/radar/parser — RSS/Atom (seção 37)", () => {
  it("extrai itens de feed RSS 2.0", () => {
    const feed = parseFeed(RSS_SAMPLE);
    expect(feed.title).toBe("Prefeitura de Cotia — Notícias");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0].title).toBe("Prefeitura anuncia obras na Raposo Tavares");
    expect(feed.items[0].url).toBe("https://exemplo.gov.br/noticia/obras-raposo");
    expect(feed.items[0].imageUrl).toBe("https://exemplo.gov.br/img/obra.jpg");
    expect(feed.items[0].publishedAt?.getTime()).toBe(
      new Date("Tue, 16 Sep 2026 10:30:00 -0300").getTime()
    );
    // CDATA com HTML vira texto limpo
    expect(feed.items[0].excerpt).toContain("As obras começam segunda-feira");
  });

  it("extrai itens de feed Atom", () => {
    const feed = parseFeed(ATOM_SAMPLE);
    expect(feed.items).toHaveLength(1);
    expect(feed.items[0].title).toBe("Alerta de chuva na região");
    expect(feed.items[0].url).toBe("https://exemplo.gov.br/alerta-chuva");
    expect(feed.items[0].excerpt).toBe("Defesa Civil emite alerta para a região.");
  });

  it("rejeita conteúdo que não é feed", () => {
    expect(() => parseFeed("<html><body>site</body></html>")).toThrow(/não é um feed/);
    expect(() => parseFeed("texto qualquer")).toThrow(/não é um feed/);
  });

  it("normaliza títulos para comparação", () => {
    expect(normalizeTitle("  CHUVA fecha a Avenida!  ")).toBe("chuva fecha a avenida");
    expect(normalizeTitle("São Roque")).toBe("sao roque");
  });

  it("contentHash é estável para o mesmo título+url", () => {
    expect(contentHash("Chuva em Cotia", "https://x.com/a")).toBe(
      contentHash("CHUVA em COTIA", "https://x.com/a")
    );
    expect(contentHash("Chuva em Cotia", "https://x.com/a")).not.toBe(
      contentHash("Chuva em Cotia", "https://x.com/b")
    );
  });
});

describe("lib/radar/duplicates — similaridade de títulos (seção 39)", () => {
  it("títulos idênticos têm similaridade 100", () => {
    expect(titleSimilarity("Chuva fecha avenida em Cotia", "chuva fecha avenida em cotia")).toBe(100);
  });

  it("títulos sem nenhum token em comum têm similaridade 0", () => {
    expect(titleSimilarity("Chuva fecha avenida", "Vacinação abre postos")).toBe(0);
  });

  it("títulos com maioria de tokens em comum têm alta similaridade", () => {
    const score = titleSimilarity(
      "Prefeitura anuncia obras na Raposo Tavares",
      "Prefeitura anuncia novas obras na Raposo"
    );
    expect(score).toBeGreaterThanOrEqual(70);
  });
});

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sources } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { cleanText, type FeedItem } from "@/lib/radar/parser";

/**
 * CONECTORES MUNICIPAIS — PRT 024 FASE G · G2
 * =====================================================================
 * Registro dos endereços HOMOLOGADOS na auditoria G1 (18/11/2026):
 * cada entrada abaixo foi verificada por HTTP real nesta missão
 * (status, tipo, título, 1º item, URL individual) — NADA é inventado.
 *
 * Política de reuso (§11): fontes regionais entram em modo "referencia"
 * — metadados + resumo permitido + link para a fonte original. NUNCA se
 * presume republicação integral de conteúdo alheio; o modo integral
 * permanece restrito às fontes já operacionais de Cotia.
 *
 * Política editorial: publicationMode "manual" — toda detecção regional
 * espera a FILA EDITORIAL (revisão humana antes de qualquer publicação).
 */

export interface MunicipalConnectorSpec {
  /** Slug da cidade (taxonomia). */
  citySlug: string;
  /** Nome da cidade para criação na taxonomia (quando ainda não existir). */
  cityName: string;
  /** Nome real da fonte (título do feed/site verificado na auditoria). */
  sourceName: string;
  /** rss = feed RSS/Atom homologado · html = página de listagem estática. */
  kind: "rss" | "html";
  /** Endereço(s) real(is) homologado(s) — o 1º é o primário. */
  urls: string[];
  /** [html] Regex sobre o href BRUTO dos links de matéria. */
  linkPattern?: string;
  /** Achado real da auditoria G1 (rastreabilidade). */
  note: string;
}

/** Links utilitários/paginação — nunca são notícia. */
export const DEFAULT_LINK_EXCLUDE =
  "^(\\d+|mais|ver todas|veja mais|leia mais|pr[oó]xima|pr[oó]ximo|anterior|in[ií]cio|voltar|\\.\\.\\.|…|>>|<<)$";

/** Frequência regional: 60 min — respeito aos sites públicos. */
export const MUNICIPAL_FREQUENCY_MINUTES = 60;

export const MUNICIPAL_CONNECTORS: MunicipalConnectorSpec[] = [
  {
    citySlug: "itapevi",
    cityName: "Itapevi",
    sourceName: "Agência Itapevi de Notícias",
    kind: "rss",
    urls: ["https://noticias.itapevi.sp.gov.br/feed/"],
    note: "G1: RSS 2.0 real (200), 5+ itens com pubDate; 1º item com URL individual 200.",
  },
  {
    citySlug: "vargem-grande-paulista",
    cityName: "Vargem Grande Paulista",
    sourceName: "Prefeitura de Vargem Grande Paulista",
    kind: "html",
    urls: ["https://www.vargemgrandepaulista.sp.gov.br/noticias"],
    linkPattern: "^(?:/)?noticia/[a-z0-9-]+",
    note: "G1: sem feed; listagem /noticias estática com links noticia/<slug> (200).",
  },
  {
    citySlug: "sao-roque",
    cityName: "São Roque",
    sourceName: "Prefeitura de São Roque",
    kind: "html",
    urls: ["https://www.saoroque.sp.gov.br/noticias"],
    linkPattern: "^/noticias/[a-z0-9-]+/[a-z0-9-]+",
    note: "G1: candidato oficial /portal/noticias redireciona para ?pagina=404; página real = /noticias (links /noticias/<categoria>/<slug>, 8+ estáticos).",
  },
  {
    citySlug: "ibiuna",
    cityName: "Ibiúna",
    sourceName: "Estância Turística de Ibiúna",
    kind: "rss",
    urls: ["https://ibiuna.sp.gov.br/feed/"],
    note: "G1: candidato /todas-as-noticias/feed/ é feed de COMENTÁRIOS; feed real = /feed/ (título do canal verificado).",
  },
  {
    citySlug: "embu-guacu",
    cityName: "Embu-Guaçu",
    sourceName: "Notícias da Prefeitura de Embu-Guaçu",
    kind: "rss",
    urls: ["https://ecrie20.com.br/embuguacu.sp.gov.br/feed.xml"],
    note: "G1: página oficial /noticias (200) aponta feed XML real com pubDate; itens misturam notícias e publicações legais (fila editorial + natureza gate).",
  },
  {
    citySlug: "embu-das-artes",
    cityName: "Embu das Artes",
    sourceName: "Prefeitura da Estância Turística de Embu das Artes",
    kind: "rss",
    urls: ["https://cidadeembudasartes.sp.gov.br/feed/"],
    note: "G1: RSS 2.0 real (200), 5+ itens; alternativas /category/noticias/feed/ e /feed/rss2/ também 200 (mesmo conteúdo).",
  },
  {
    citySlug: "sao-lourenco-da-serra",
    cityName: "São Lourenço da Serra",
    sourceName: "Prefeitura Municipal de São Lourenço da Serra",
    kind: "rss",
    urls: ["https://saolourencodaserra.sp.gov.br/novo/feed/"],
    note: "G1: RSS 2.0 real (200), 5+ itens; mistura notícias e publicações legais.",
  },
  {
    citySlug: "osasco",
    cityName: "Osasco",
    sourceName: "Prefeitura de Osasco",
    kind: "rss",
    urls: ["https://osasco.sp.gov.br/feed/"],
    note: "G1: RSS 2.0 real (200), 5+ itens com pubDate; 1º item com URL individual 200.",
  },
  {
    citySlug: "carapicuiba",
    cityName: "Carapicuíba",
    sourceName: "Prefeitura de Carapicuíba",
    kind: "html",
    urls: ["https://www.carapicuiba.sp.gov.br/portal/noticias"],
    linkPattern: "^/portal/noticias/0/3/[0-9]+/[a-z0-9-]+",
    note: "G1: candidato /noticia/ = 404; página real = /portal/noticias (links /portal/noticias/0/3/<id>/<slug>, 8+ estáticos).",
  },
  {
    citySlug: "barueri",
    cityName: "Barueri",
    sourceName: "Prefeitura Municipal de Barueri",
    kind: "rss",
    urls: ["https://portal.barueri.sp.gov.br/feed"],
    note: "G1: RSS 2.0 real (200), 6 itens com pubDate real (18/11/2026); 1º item com URL individual 200.",
  },
];

/** Municípios AUDITADOS mas SEM conector homologado (G1 — registrados, não inventados). */
export const MUNICIPAL_BLOCKED = [
  {
    citySlug: "itapecerica-da-serra",
    reason:
      "Página /noticias real (200) mas listagem renderizada por JS (0 links estáticos); /feed/, /rss, /noticias/feed/ e /sitemap.xml → 404; sem feed descoberto.",
  },
  {
    citySlug: "sao-paulo",
    reason:
      "Página /todas-as-notícias/ real (200, portal Liferay) mas listagem JS sem links/RSS no HTML estático; sem feed descoberto.",
  },
  {
    citySlug: "jandira",
    reason:
      "Página /Noticias/ é SPA Vite (conteúdo 100% cliente); API de notícias não identificável no bundle estático; sem feed descoberto.",
  },
];

/** Conector homologado cujo URL corresponde ao endereço informado. */
export function specForUrl(url: string): MunicipalConnectorSpec | undefined {
  const normalized = url.trim().replace(/\/+$/, "");
  return MUNICIPAL_CONNECTORS.find((spec) =>
    spec.urls.some((u) => u.trim().replace(/\/+$/, "") === normalized)
  );
}

/**
 * Extrai itens de uma LISTAGEM HTML estática (conector html).
 * Puro e testável: sem rede, sem banco. Data/excerto/imagem ficam
 * honestamente nulos — o enriquecimento ocorre na importação.
 */
export function extractListingItems(
  html: string,
  baseUrl: string,
  spec: Pick<MunicipalConnectorSpec, "linkPattern">
): FeedItem[] {
  const pattern = spec.linkPattern ? new RegExp(spec.linkPattern, "i") : null;
  if (!pattern) return [];
  const exclude = new RegExp(DEFAULT_LINK_EXCLUDE, "i");

  const seen = new Set<string>();
  const items: FeedItem[] = [];
  const anchor = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(anchor)) {
    const rawHref = match[1].trim();
    if (!pattern.test(rawHref)) continue;
    const title = cleanText(match[2]);
    if (!title || exclude.test(title)) continue;
    let url: string;
    try {
      url = new URL(rawHref, baseUrl).href;
    } catch {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    items.push({ title, url, excerpt: null, imageUrl: null, publishedAt: null });
    if (items.length >= 30) break;
  }
  return items;
}

/**
 * Conteúdo do modo "referencia" (§11): apenas o resumo permitido e a
 * indicação honesta da fonte — SEM republicação integral de conteúdo
 * alheio. O link original é exibido na ficha da notícia (originalUrl).
 */
export function buildReferenceContent(input: {
  excerpt: string | null;
  sourceName: string | null;
}): string {
  const sourceLabel = input.sourceName ?? "site oficial do município";
  const paragraphs = input.excerpt
    ? input.excerpt
        .replace(/\n{2,}/g, "\n")
        .split("\n")
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => `<p>${p}</p>`)
        .join("")
    : "";
  return (
    paragraphs +
    `<p><strong>Fonte:</strong> ${sourceLabel}. Matéria completa no site oficial —` +
    ` o link original consta na ficha desta notícia.</p>`
  );
}

export interface EnsureSourcesResult {
  created: number;
  existing: number;
}

/**
 * Registra as fontes homologadas no banco local (idempotente por URL).
 * Cria a cidade na taxonomia quando ainda não existe (dados de lab).
 * publicationMode SEMPRE "manual": fila editorial, revisão humana.
 */
export async function ensureMunicipalSources(): Promise<EnsureSourcesResult> {
  const db = getDb();
  if (!db) return { created: 0, existing: 0 };
  let created = 0;
  let existing = 0;

  for (const spec of MUNICIPAL_CONNECTORS) {
    let city = await db.query.cities.findFirst({ where: eq(cities.slug, spec.citySlug) });
    if (!city) {
      await db
        .insert(cities)
        .values({ slug: spec.citySlug, name: spec.cityName, state: "SP" })
        .onConflictDoNothing({ target: [cities.slug] });
      city = await db.query.cities.findFirst({ where: eq(cities.slug, spec.citySlug) });
    }
    const url = spec.urls[0];
    const found = await db.query.sources.findFirst({ where: eq(sources.url, url) });
    if (found) {
      existing += 1;
      continue;
    }
    const host = (() => {
      try {
        return new URL(url).hostname;
      } catch {
        return null;
      }
    })();
    await db.insert(sources).values({
      name: spec.sourceName,
      cityId: city?.id ?? null,
      url,
      type: spec.kind,
      isActive: true,
      frequencyMinutes: MUNICIPAL_FREQUENCY_MINUTES,
      publicationMode: "manual",
      domain: host,
      newsUrl: url,
      config: {
        reuse: "referencia",
        ...(spec.kind === "html" ? { linkPattern: spec.linkPattern } : {}),
      },
    });
    created += 1;
  }
  return { created, existing };
}

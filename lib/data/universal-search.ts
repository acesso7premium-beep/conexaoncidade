import { getEvents, getJobs, getServicesData, type JobSummary, type ServiceData } from "@/lib/data/directory";
import { queryArticles } from "@/lib/data/articles";
import type { EventSummary } from "@/lib/types/content";

/** Limites por fonte na visão "Tudo" (a visão por aba lista até 30). */
const OVERVIEW_LIMITS = { noticias: 5, eventos: 6, servicos: 4, empregos: 5 } as const;
const TAB_LIMIT = 30;

export type SearchTipo = "tudo" | "noticias" | "eventos" | "servicos" | "empregos";

export interface UniversalSearchCounts {
  noticias: number;
  eventos: number;
  servicos: number;
  empregos: number;
}

export interface UniversalSearchResult {
  query: string;
  counts: UniversalSearchCounts;
  noticias: Awaited<ReturnType<typeof queryArticles>>;
  eventos: EventSummary[];
  servicos: ServiceData[];
  empregos: JobSummary[];
}

/** Comparação case/acento-insensível (pt-BR): "saude" encontra "Saúde". */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function searchFilter(query: string) {
  const needle = normalize(query);
  return (...values: (string | null | undefined)[]): boolean =>
    values.some((v) => v && normalize(v).includes(needle));
}

/** Eventos futuros primeiro, depois os passados (ordem estável por data). */
function orderUpcomingFirst<T extends { date: string }>(rows: T[]): T[] {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return [...rows].sort((a, b) => {
    const aUpcoming = a.date >= today ? 0 : 1;
    const bUpcoming = b.date >= today ? 0 : 1;
    if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
    return a.date.localeCompare(b.date);
  });
}

/**
 * BUSCA UNIVERSAL (Fase 3 do redesign mobile-first).
 *
 * Fontes de hoje: notícias, eventos, serviços e empregos. A arquitetura
 * não é limitada a notícias — empresas/guia comercial, locais e demais
 * fontes entram como mais um bloco aqui e uma aba na página /busca.
 *
 * Notícias usam a busca existente (título, chapéu, subtítulo, conteúdo
 * + paginação); as demais fontes reutilizam os módulos de dados da
 * agenda/empregos/serviços com filtro case/acento-insensível.
 */
export async function universalSearch(params: {
  query: string;
  citySlug?: string;
  categorySlug?: string;
  page?: number;
  tipo?: SearchTipo;
}): Promise<UniversalSearchResult> {
  const { query, citySlug, categorySlug, page = 1, tipo = "tudo" } = params;

  const empty: UniversalSearchResult = {
    query,
    counts: { noticias: 0, eventos: 0, servicos: 0, empregos: 0 },
    noticias: { items: [], total: 0, page: 1, limit: 15, pages: 1 },
    eventos: [],
    servicos: [],
    empregos: [],
  };
  if (!query) return empty;

  const newsLimit = tipo === "noticias" ? 15 : OVERVIEW_LIMITS.noticias;

  const [noticias, allEvents, allJobs, allServices] = await Promise.all([
    queryArticles({ page, limit: newsLimit, q: query, citySlug, categorySlug }),
    getEvents({ citySlug }),
    getJobs(citySlug),
    getServicesData(),
  ]);

  const matches = searchFilter(query);
  const eventos = orderUpcomingFirst(
    allEvents.filter((e) => matches(e.name, e.description, e.local, e.organizer))
  );
  const empregos = allJobs.filter((j) =>
    matches(j.empresa, j.cargo, j.description, j.requirements, j.source)
  );
  const servicos = allServices.filter((s) => matches(s.name, s.description));

  return {
    query,
    counts: {
      noticias: noticias.total,
      eventos: eventos.length,
      servicos: servicos.length,
      empregos: empregos.length,
    },
    noticias,
    eventos:
      tipo === "tudo"
        ? eventos.slice(0, OVERVIEW_LIMITS.eventos)
        : eventos.slice(0, TAB_LIMIT),
    servicos:
      tipo === "tudo"
        ? servicos.slice(0, OVERVIEW_LIMITS.servicos)
        : servicos.slice(0, TAB_LIMIT),
    empregos:
      tipo === "tudo"
        ? empregos.slice(0, OVERVIEW_LIMITS.empregos)
        : empregos.slice(0, TAB_LIMIT),
  };
}

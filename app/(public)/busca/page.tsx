import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/ui/search-box";
import { ArticleGrid } from "@/components/pages/article-grid";
import { EventCard } from "@/components/news/event-card";
import { JobCard } from "@/components/news/job-card";
import { ServiceCard } from "@/components/news/service-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import {
  universalSearch,
  type SearchTipo,
  type UniversalSearchCounts,
} from "@/lib/data/universal-search";
import { getActiveCities } from "@/lib/data/cities";
import { getActiveCategories } from "@/lib/data/categories";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = buildMetadata({
  title: "Busca",
  description: "Pesquise em notícias, eventos, serviços e empregos do portal.",
  path: "/busca",
});

/** Abas da busca universal (Fase 3) — uma por fonte; novas fontes entram aqui. */
const TABS: { id: SearchTipo; label: string }[] = [
  { id: "tudo", label: "Tudo" },
  { id: "noticias", label: "Notícias" },
  { id: "eventos", label: "Eventos" },
  { id: "servicos", label: "Serviços" },
  { id: "empregos", label: "Empregos" },
];

/**
 * BUSCA UNIVERSAL (Fase 3 do redesign) — resultado multi-fonte com abas:
 * notícias (paginação preservada), eventos, serviços e empregos.
 * O filtro por cidade vale para notícias, eventos e empregos.
 */
export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    cidade?: string;
    categoria?: string;
    page?: string;
    tipo?: string;
  }>;
}) {
  const { q, cidade, categoria, page: pageParam, tipo } = await searchParams;
  const query = q?.trim() ?? "";
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const currentTipo: SearchTipo = TABS.some((t) => t.id === tipo)
    ? (tipo as SearchTipo)
    : "tudo";

  const [result, cities, categories] = await Promise.all([
    universalSearch({
      query,
      citySlug: cidade,
      categorySlug: categoria,
      page,
      tipo: currentTipo,
    }),
    getActiveCities(),
    getActiveCategories(),
  ]);

  const totalGeral =
    result.counts.noticias +
    result.counts.eventos +
    result.counts.servicos +
    result.counts.empregos;

  const tabHref = (id: SearchTipo) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (cidade) params.set("cidade", cidade);
    if (categoria) params.set("categoria", categoria);
    if (id !== "tudo") params.set("tipo", id);
    const qs = params.toString();
    return `/busca${qs ? `?${qs}` : ""}`;
  };

  const hrefBuilder = (p: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (cidade) params.set("cidade", cidade);
    if (categoria) params.set("categoria", categoria);
    if (currentTipo !== "tudo") params.set("tipo", currentTipo);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/busca${qs ? `?${qs}` : ""}`;
  };

  const countFor = (id: SearchTipo): number =>
    id === "tudo" ? totalGeral : (result.counts[id as keyof UniversalSearchCounts] ?? 0);

  const summaryFor = (label: string, count: number) => (
    <p className="mb-4 text-sm text-ink-soft" aria-live="polite">
      {count > 0 ? (
        <>
          <strong className="text-ink">{count}</strong>{" "}
          {count === 1 ? "resultado" : "resultados"} em {label} para{" "}
          <strong className="text-ink">“{query}”</strong>
        </>
      ) : (
        <>
          Nenhum resultado em {label} para{" "}
          <strong className="text-ink">“{query}”</strong>
        </>
      )}
      {cidade || categoria ? " com os filtros aplicados" : ""}.
    </p>
  );

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Busca", path: "/busca" },
        ])}
      />
      <div className="mx-auto max-w-4xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Busca" }]} />

        <h1 className="mt-4 font-editorial text-2xl font-bold text-ink md:text-3xl">
          Busca
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Pesquise em notícias, eventos, serviços e empregos do portal.
        </p>

        <SearchBox className="mt-5" initialQuery={query} autoFocus={!query} />

        {query && (
          <div className="mt-6">
            <div
              role="tablist"
              aria-label="Tipos de resultado"
              className="mb-4 flex flex-wrap gap-2"
            >
              {TABS.map((tab) => {
                const active = tab.id === currentTipo;
                return (
                  <Link
                    key={tab.id}
                    href={tabHref(tab.id)}
                    role="tab"
                    aria-selected={active}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      active
                        ? "bg-primary text-black"
                        : "border border-line bg-background text-ink-soft hover:border-primary hover:text-primary-dark"
                    )}
                  >
                    {tab.label}
                    <span className={cn("ml-1.5", active ? "opacity-70" : "opacity-60")}>
                      ({countFor(tab.id)})
                    </span>
                  </Link>
                );
              })}
            </div>

            {(cidade || categoria) && (
              <div className="mb-4 flex flex-wrap gap-2" aria-label="Filtros ativos">
                {cidade && (
                  <a
                    href={hrefBuilder(1).replace(`cidade=${cidade}`, "").replace("&&", "&")}
                    className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-white"
                  >
                    {cities.find((c) => c.slug === cidade)?.name ?? cidade} ✕
                  </a>
                )}
                {categoria && (
                  <a
                    href={hrefBuilder(1).replace(`categoria=${categoria}`, "").replace("&&", "&")}
                    className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white"
                  >
                    {categories.find((c) => c.slug === categoria)?.name ?? categoria} ✕
                  </a>
                )}
              </div>
            )}

            {totalGeral === 0 && (
              <EmptyState
                title={`Nenhum resultado para “${query}”`}
                description="Tente outros termos, remova os filtros ou busque por outra palavra."
                action={
                  <Link
                    href="/busca"
                    className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-primary-dark"
                  >
                    Limpar busca
                  </Link>
                }
              />
            )}

            {totalGeral > 0 && currentTipo === "tudo" && (
              <div className="space-y-8">
                {result.counts.noticias > 0 && (
                  <section aria-label="Resultados em notícias">
                    <div className="mb-3 flex items-end justify-between gap-2">
                      <h2 className="font-editorial text-lg font-bold text-ink">Notícias</h2>
                      {result.counts.noticias > result.noticias.items.length && (
                        <Link
                          href={tabHref("noticias")}
                          className="text-xs font-bold text-primary-dark hover:underline"
                        >
                          Ver todas ({result.counts.noticias}) →
                        </Link>
                      )}
                    </div>
                    <ArticleGrid
                      eyebrow="Notícias"
                      title=""
                      items={result.noticias.items}
                      page={1}
                      pages={1}
                      hrefBuilder={hrefBuilder}
                      emptyMessage=""
                    />
                  </section>
                )}

                {result.counts.eventos > 0 && (
                  <section aria-label="Resultados em eventos">
                    <div className="mb-3 flex items-end justify-between gap-2">
                      <h2 className="font-editorial text-lg font-bold text-ink">Eventos</h2>
                      {result.counts.eventos > result.eventos.length && (
                        <Link
                          href={tabHref("eventos")}
                          className="text-xs font-bold text-primary-dark hover:underline"
                        >
                          Ver todos ({result.counts.eventos}) →
                        </Link>
                      )}
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {result.eventos.map((event) => (
                        <EventCard key={event.id} event={event} />
                      ))}
                    </div>
                  </section>
                )}

                {result.counts.servicos > 0 && (
                  <section aria-label="Resultados em serviços">
                    <div className="mb-3 flex items-end justify-between gap-2">
                      <h2 className="font-editorial text-lg font-bold text-ink">Serviços</h2>
                      {result.counts.servicos > result.servicos.length && (
                        <Link
                          href={tabHref("servicos")}
                          className="text-xs font-bold text-primary-dark hover:underline"
                        >
                          Ver todos ({result.counts.servicos}) →
                        </Link>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {result.servicos.map((service) => (
                        <ServiceCard
                          key={service.slug}
                          service={{
                            slug: service.slug,
                            name: service.name,
                            description: service.description,
                            icon: service.icon ?? "FileText",
                            href: service.url ?? `/servicos/${service.slug}`,
                          }}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {result.counts.empregos > 0 && (
                  <section aria-label="Resultados em empregos">
                    <div className="mb-3 flex items-end justify-between gap-2">
                      <h2 className="font-editorial text-lg font-bold text-ink">Empregos</h2>
                      {result.counts.empregos > result.empregos.length && (
                        <Link
                          href={tabHref("empregos")}
                          className="text-xs font-bold text-primary-dark hover:underline"
                        >
                          Ver todas ({result.counts.empregos}) →
                        </Link>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {result.empregos.map((job) => (
                        <JobCard key={job.id} job={job} />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {totalGeral > 0 && currentTipo === "noticias" && (
              <div>
                {summaryFor("notícias", result.counts.noticias)}
                <ArticleGrid
                  eyebrow="Resultados"
                  title="Notícias encontradas"
                  items={result.noticias.items}
                  page={page}
                  pages={result.noticias.pages}
                  hrefBuilder={hrefBuilder}
                  emptyMessage="Tente outros termos ou remova os filtros."
                />
                <div className="mt-8 flex flex-wrap gap-2" aria-label="Refinar busca">
                  {cities.slice(0, 10).map((city) => (
                    <a
                      key={city.slug}
                      href={`/busca?${new URLSearchParams({
                        ...(query ? { q: query } : {}),
                        ...(categoria ? { categoria } : {}),
                        cidade: city.slug,
                      })}`}
                      className="rounded-full border border-line bg-background px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-primary-dark"
                    >
                      {city.name}
                    </a>
                  ))}
                  {categories.slice(0, 8).map((category) => (
                    <a
                      key={category.slug}
                      href={`/busca?${new URLSearchParams({
                        ...(query ? { q: query } : {}),
                        ...(cidade ? { cidade } : {}),
                        categoria: category.slug,
                      })}`}
                      className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-strong"
                    >
                      {category.name}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {totalGeral > 0 && currentTipo === "eventos" && (
              <div>
                {summaryFor("eventos", result.counts.eventos)}
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {result.eventos.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              </div>
            )}

            {totalGeral > 0 && currentTipo === "servicos" && (
              <div>
                {summaryFor("serviços", result.counts.servicos)}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {result.servicos.map((service) => (
                    <ServiceCard
                      key={service.slug}
                      service={{
                        slug: service.slug,
                        name: service.name,
                        description: service.description,
                        icon: service.icon ?? "FileText",
                        href: service.url ?? `/servicos/${service.slug}`,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {totalGeral > 0 && currentTipo === "empregos" && (
              <div>
                {summaryFor("empregos", result.counts.empregos)}
                <div className="grid gap-3 md:grid-cols-2">
                  {result.empregos.map((job) => (
                    <JobCard key={job.id} job={job} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!query && (
          <div className="mt-8">
            <p className="text-sm font-semibold text-ink-soft">Sugestões rápidas:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.slice(0, 8).map((category) => (
                <a
                  key={category.slug}
                  href={`/categoria/${category.slug}`}
                  className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-strong"
                >
                  {category.name}
                </a>
              ))}
              <Link
                href="/agora"
                className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-primary-dark"
              >
                Conexão Agora
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

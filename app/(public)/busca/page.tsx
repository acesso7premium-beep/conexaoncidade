import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/ui/search-box";
import { ArticleGrid } from "@/components/pages/article-grid";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { getActiveCities } from "@/lib/data/cities";
import { getActiveCategories } from "@/lib/data/categories";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Busca",
  description: "Pesquise em notícias, serviços e eventos do portal.",
  path: "/busca",
});

const PAGE_SIZE = 15;

/**
 * BUSCA (seções 30/46) — consulta real em título, chapéu, subtítulo e
 * conteúdo, com filtros por cidade e categoria.
 */
export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cidade?: string; categoria?: string; page?: string }>;
}) {
  const { q, cidade, categoria, page: pageParam } = await searchParams;
  const query = q?.trim() ?? "";
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const [result, cities, categories] = await Promise.all([
    queryArticles({
      page,
      limit: PAGE_SIZE,
      q: query || undefined,
      citySlug: cidade,
      categorySlug: categoria,
    }),
    getActiveCities(),
    getActiveCategories(),
  ]);

  const hrefBuilder = (p: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (cidade) params.set("cidade", cidade);
    if (categoria) params.set("categoria", categoria);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/busca${qs ? `?${qs}` : ""}`;
  };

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
          Pesquise em notícias do portal — título, chapéu, subtítulo e conteúdo.
        </p>

        <SearchBox className="mt-5" initialQuery={query} autoFocus={!query} />

        {query && (
          <div className="mt-6">
            <p className="mb-4 text-sm text-ink-soft" aria-live="polite">
              {result.total > 0 ? (
                <>
                  <strong className="text-ink">{result.total}</strong>{" "}
                  {result.total === 1 ? "resultado" : "resultados"} para{" "}
                  <strong className="text-ink">“{query}”</strong>
                </>
              ) : (
                <>
                  Nenhum resultado para <strong className="text-ink">“{query}”</strong>
                </>
              )}
              {cidade || categoria ? " com os filtros aplicados" : ""}.
            </p>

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

            <ArticleGrid
              eyebrow="Resultados"
              title="Notícias encontradas"
              items={result.items}
              page={page}
              pages={result.pages}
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

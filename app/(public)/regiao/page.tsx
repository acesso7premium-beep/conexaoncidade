import type { Metadata } from "next";
import { MapPinned } from "lucide-react";
import { ArticleGrid } from "@/components/pages/article-grid";
import { CityCard } from "@/components/news/city-card";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { getActiveCategories } from "@/lib/data/categories";
import { getActiveCities } from "@/lib/data/cities";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import Link from "next/link";

export const revalidate = 300;

const PAGE_SIZE = 12;

export const metadata: Metadata = buildMetadata({
  title: "Região",
  description:
    "Notícias de toda a região metropolitana: Cotia, Itapevi, Vargem Grande Paulista, São Roque, Ibiúna, Embu das Artes, Itapecerica da Serra, Osasco, Barueri e Carapicuíba.",
  path: "/regiao",
});

/** Página Região — agregado de todas as cidades de cobertura (Fase 6). */
export default async function RegiaoPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const [result, cities, categories] = await Promise.all([
    queryArticles({ page, limit: PAGE_SIZE }),
    getActiveCities(),
    getActiveCategories(),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Região", path: "/regiao" },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Região" }]} />

        <header className="mt-4 flex items-center gap-3 md:mt-6">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary text-white"
          >
            <MapPinned className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Cobertura metropolitana
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">Região</h1>
          </div>
        </header>

        {/* Cidades de cobertura */}
        <section aria-labelledby="cidades-regiao" className="mt-6">
          <h2 id="cidades-regiao" className="text-sm font-bold text-ink">
            Cidades de cobertura
          </h2>
          <div className="scroll-x -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
            {cities.map((city) => (
              <CityCard key={city.slug} city={city} />
            ))}
          </div>
        </section>

        {/* Editorias */}
        <nav aria-label="Editorias da região" className="mt-6 flex flex-wrap gap-2">
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={`/categoria/${category.slug}`}
              className="rounded-full border border-line bg-background px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-primary-dark"
            >
              {category.name}
            </Link>
          ))}
        </nav>

        <div className="mt-8">
          <ArticleGrid
            eyebrow="Em tempo real"
            title="Últimas da região"
            items={result.items}
            page={page}
            pages={result.pages}
            hrefBuilder={(p) => `/regiao?page=${p}`}
          />
        </div>
      </div>
    </>
  );
}

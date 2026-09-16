import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { ArticleGrid } from "@/components/pages/article-grid";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { getCategoryBySlugData } from "@/lib/data/categories";
import { getCityBySlugData } from "@/lib/data/cities";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string; categoria: string }>;
}): Promise<Metadata> {
  const { cidade, categoria } = await params;
  const [city, category] = await Promise.all([
    getCityBySlugData(cidade),
    getCategoryBySlugData(categoria),
  ]);
  if (!city || !category) return { title: "Página não encontrada" };
  return buildMetadata({
    title: `${category.name} em ${city.name}`,
    description: `Notícias da editoria ${category.name} em ${city.name} (${city.state}).`,
    path: `/${city.slug}/${category.slug}`,
  });
}

/** Editoria dentro da cidade: /cotia/saude (Fase 6). */
export default async function CityCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ cidade: string; categoria: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { cidade, categoria } = await params;
  const { page: pageParam } = await searchParams;
  const [city, category] = await Promise.all([
    getCityBySlugData(cidade),
    getCategoryBySlugData(categoria),
  ]);
  if (!city || !category) notFound();

  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const result = await queryArticles({
    page,
    limit: PAGE_SIZE,
    citySlug: city.slug,
    categorySlug: category.slug,
  });

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: city.name, path: `/${city.slug}` },
          { name: category.name, path: `/${city.slug}/${category.slug}` },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb
          items={[
            { label: "Início", href: "/" },
            { label: city.name, href: `/${city.slug}` },
            { label: category.name },
          ]}
        />

        <header className="mt-4 flex items-center gap-3 md:mt-6">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-dark"
          >
            <FolderOpen className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              {city.name} · {city.state}
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              {category.name} em {city.name}
            </h1>
          </div>
        </header>

        <div className="mt-6">
          <ArticleGrid
            eyebrow="Editoria"
            title={category.name}
            items={result.items}
            page={page}
            pages={result.pages}
            hrefBuilder={(p) => `/${city.slug}/${category.slug}?page=${p}`}
            emptyMessage={`Nenhuma notícia de ${category.name} em ${city.name} ainda`}
          />
        </div>
      </div>
    </>
  );
}

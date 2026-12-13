import type { Metadata } from "next";
import Link from "next/link";
import { getLang } from "@/lib/i18n";
import { DICTIONARIES, DEFAULT_LANG } from "@/lib/i18n/dictionaries";

/** Traduz labels do config por chave derivada (fallback PT). */
function labelKey(label: string): string {
  return "label." + label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
}
export function trLabel(lang: string, label: string): string {
  const key = labelKey(label);
  return DICTIONARIES[lang as keyof typeof DICTIONARIES]?.[key]
    ?? DICTIONARIES[DEFAULT_LANG][key] ?? label;
}

import { notFound } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { ArticleGrid } from "@/components/pages/article-grid";
import { AdSlot } from "@/components/ui/ad-slot";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Tag } from "@/components/ui/tag";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { getCategoryBySlugData } from "@/lib/data/categories";
import { getActiveCities } from "@/lib/data/cities";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const lang = await getLang();
  const { slug } = await params;
  const category = await getCategoryBySlugData(slug);
  if (!category) return { title: "Editoria não encontrada" };
  return buildMetadata({
    title: category.name,
    description:
      category.description ??
      `Notícias da editoria ${trLabel(lang, category.name)} em Cotia e região metropolitana.`,
    path: `/categoria/${category.slug}`,
  });
}

/** Página de editoria/categoria (Fase 6) — filtros por cidade. */
export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; cidade?: string }>;
}) {
  const lang = await getLang();
  const { slug } = await params;
  const { page: pageParam, cidade } = await searchParams;
  const category = await getCategoryBySlugData(slug);
  if (!category) notFound();

  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const [result, cities] = await Promise.all([
    queryArticles({ page, limit: PAGE_SIZE, categorySlug: slug, citySlug: cidade }),
    getActiveCities(),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: category.name, path: `/categoria/${category.slug}` },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb
          items={[
            { label: "Início", href: "/" },
            { label: "Editorias", href: "/regiao" },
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
              Editoria
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              {trLabel(lang, category.name)}
            </h1>
          </div>
        </header>

        {/* Filtro por cidade */}
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Filtrar por cidade">
          <Tag label="Todas as cidades" href={`/categoria/${slug}`} selected={!cidade} />
          {cities.map((city) => (
            <Tag
              key={city.slug}
              label={city.name}
              href={`/categoria/${slug}?cidade=${city.slug}`}
              selected={cidade === city.slug}
            />
          ))}
        </div>

        <div className="mt-6">
          <AdSlot code="AD-CATEGORY-01" page="category" categorySlug={slug} className="mb-6" sponsorship />
          <AdSlot code="AD-CATEGORY-01" page="category" categorySlug={slug} className="mb-6" />
          <ArticleGrid
            eyebrow="Editoria"
            title={
              cidade
                ? `${trLabel(lang, category.name)} em ${cities.find((c) => c.slug === cidade)?.name ?? cidade}`
                : category.name
            }
            items={result.items}
            page={page}
            pages={result.pages}
            hrefBuilder={(p) =>
              `/categoria/${slug}?page=${p}${cidade ? `&cidade=${cidade}` : ""}`
            }
            emptyMessage={`Nenhuma notícia publicada em ${trLabel(lang, category.name)} ainda`}
          />
          {/* PRT 020 A1 — religação: nativo (AD-CATEGORY-02) e painel
              lateral (AD-CATEGORY-03) na editoria. Ambos colapsam sem
              campanha; AD-CATEGORY-03 é registrado como sidebar e entra
              centralizado no fluxo único desta página. */}
          <AdSlot code="AD-CATEGORY-02" page="category" categorySlug={slug} className="mt-8" />
          <AdSlot
            code="AD-CATEGORY-03"
            page="category"
            categorySlug={slug}
            className="mx-auto mt-8 w-full max-w-[300px]"
          />
        </div>

        <p className="mt-10 text-center text-xs text-ink-faint">
          Não encontrou o que procurava?{" "}
          <Link href="/busca" className="font-semibold text-primary-dark hover:underline">
            Use a busca do portal
          </Link>
        </p>
      </div>
    </>
  );
}

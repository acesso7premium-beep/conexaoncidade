import type { Metadata } from "next";
import { ArticleGrid } from "@/components/pages/article-grid";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Últimas notícias",
  description:
    "Feed cronológico com as últimas notícias de Cotia e região metropolitana.",
  path: "/ultimas",
});

const PAGE_SIZE = 15;

/**
 * ÚLTIMAS NOTÍCIAS (seção 10) — feed cronológico com horário, thumbnail,
 * título, categoria e cidade, com paginação (nunca carrega centenas de
 * matérias de uma vez).
 */
export default async function UltimasPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const result = await queryArticles({ page, limit: PAGE_SIZE });

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Últimas", path: "/ultimas" },
        ])}
      />
      <div className="mx-auto max-w-4xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Últimas" }]} />
        <div className="mt-4 md:mt-6">
          <ArticleGrid
            eyebrow="Em tempo real"
            title="Últimas notícias"
            description="Publicações mais recentes de Cotia e região, atualizadas ao longo do dia."
            items={result.items}
            page={page}
            pages={result.pages}
            hrefBuilder={(p) => `/ultimas?page=${p}`}
            variant="list"
          />
        </div>
      </div>
    </>
  );
}

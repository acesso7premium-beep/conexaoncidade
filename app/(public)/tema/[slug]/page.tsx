import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { History } from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { FollowButton } from "@/components/ui/follow-button";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { JsonLd } from "@/components/seo/json-ld";
import { queryArticles } from "@/lib/data/articles";
import { getTopicBySlugData } from "@/lib/data/topics";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDatePtBR, formatTimePtBR } from "@/lib/format";
import Link from "next/link";

export const revalidate = 300;

const PAGE_SIZE = 20;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const topic = await getTopicBySlugData(slug);
  if (!topic) return { title: "Tema não encontrado" };
  return buildMetadata({
    title: topic.name,
    description:
      topic.description ??
      `Acompanhe todas as matérias do assunto ${topic.name} em ordem cronológica.`,
    path: `/tema/${topic.slug}`,
  });
}

/**
 * Página de tema (Fase 6 / seção 19) — linha do tempo completa do
 * assunto, em ordem cronológica, com "Acompanhar assunto" (seção 20).
 */
export default async function TopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const topic = await getTopicBySlugData(slug);
  if (!topic) notFound();

  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const result = await queryArticles({
    page,
    limit: PAGE_SIZE,
    topicSlug: slug,
    order: "published_asc",
  });

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: topic.name, path: `/tema/${topic.slug}` },
        ])}
      />
      <div className="mx-auto max-w-4xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: topic.name }]} />

        <header className="mt-4 rounded-xl border border-line bg-surface p-5 md:mt-6 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark">
                <History className="size-4" aria-hidden />
                Entenda o assunto
              </p>
              <h1 className="mt-1 font-editorial text-2xl font-bold text-ink md:text-3xl">
                {topic.name}
              </h1>
              {topic.description && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
                  {topic.description}
                </p>
              )}
            </div>
            <FollowButton label="Acompanhar assunto" />
          </div>
        </header>

        <section aria-label={`Linha do tempo de ${topic.name}`} className="mt-8">
          <h2 className="font-editorial text-xl font-bold text-ink">
            Linha do tempo ({result.total})
          </h2>
          {result.items.length > 0 ? (
            <>
              <ol className="mt-4 space-y-0">
                {result.items.map((article, index) => (
                  <li key={article.id} className="relative border-l-2 border-line pb-6 pl-5 last:pb-0">
                    <span
                      aria-hidden
                      className={index === 0 ? "absolute -left-[7px] top-1.5 size-3 rounded-full bg-primary ring-4 ring-primary-soft" : "absolute -left-[5px] top-1.5 size-2 rounded-full bg-line"}
                    />
                    <p className="text-xs font-bold tabular-nums text-primary-dark">
                      <time dateTime={article.publishedAt}>
                        {formatDatePtBR(article.publishedAt)} às {formatTimePtBR(article.publishedAt)}
                      </time>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {article.chapeu && (
                        <Badge variant="category" size="sm">{article.chapeu}</Badge>
                      )}
                      {article.city && (
                        <Badge variant="neutral" size="sm">{article.city.name}</Badge>
                      )}
                    </div>
                    <Link
                      href={`/noticia/${article.slug}`}
                      className="mt-1.5 block font-editorial text-base font-bold leading-snug text-ink hover:text-primary-dark hover:underline md:text-lg"
                    >
                      {article.title}
                    </Link>
                    {article.subtitle && (
                      <p className="mt-1 line-clamp-2 text-sm text-ink-soft">
                        {article.subtitle}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
              <Pagination
                currentPage={page}
                totalPages={result.pages}
                hrefBuilder={(p) => `/tema/${slug}?page=${p}`}
                className="mt-6"
              />
            </>
          ) : (
            <EmptyState
              className="mt-4"
              icon={History}
              title="Ainda não há matérias neste assunto"
              description="Quando a redação publicar sobre este tema, a linha do tempo aparecerá aqui em ordem cronológica."
            />
          )}
        </section>
      </div>
    </>
  );
}

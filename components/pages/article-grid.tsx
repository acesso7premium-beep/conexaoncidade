import { NewsCard } from "@/components/news/news-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import type { ArticleLite } from "@/lib/types/content";

export interface ArticleGridProps {
  eyebrow?: string;
  title: string;
  description?: string;
  items: ArticleLite[];
  page: number;
  pages: number;
  hrefBuilder: (page: number) => string;
  /** "list" para feed cronológico, "default" para grades. */
  variant?: "default" | "list";
  emptyMessage?: string;
}

/**
 * Grade/feed de artigos com paginação — base das páginas de Últimas,
 * editoria, cidade, região e tema (Fase 6). Nunca carrega centenas
 * de matérias de uma vez (seção 10).
 */
export function ArticleGrid({
  eyebrow,
  title,
  description,
  items,
  page,
  pages,
  hrefBuilder,
  variant = "default",
  emptyMessage = "Nenhuma notícia publicada ainda",
}: ArticleGridProps) {
  return (
    <section aria-labelledby="lista-titulo">
      <SectionHeading
        id="lista-titulo"
        eyebrow={eyebrow}
        title={title}
        description={description}
      />
      {items.length > 0 ? (
        <>
          {variant === "list" ? (
            <div className="divide-y divide-line">
              {items.map((article) => (
                <NewsCard key={article.id} article={article} variant="list" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((article) => (
                <NewsCard key={article.id} article={article} />
              ))}
            </div>
          )}
          <Pagination
            currentPage={page}
            totalPages={pages}
            hrefBuilder={hrefBuilder}
            className="mt-8"
          />
        </>
      ) : (
        <EmptyState title={emptyMessage} description="Volte em instantes ou explore outras editorias." />
      )}
    </section>
  );
}

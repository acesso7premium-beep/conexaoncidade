"use client";

import Link from "next/link";
import { NewsImage } from "@/components/news/news-image";
import { Badge } from "@/components/ui/badge";
import { timeAgoPtBR } from "@/lib/format";
import { trackEvent } from "@/lib/analytics/track";
import type { ArticleLite } from "@/lib/types/content";

/**
 * Últimas notícias — carrossel horizontal (mobile, Fase 4).
 * Card compacto: imagem, categoria, título e tempo relativo ("há 2 h").
 * Swipe via scroll-snap; sem JavaScript de carrossel.
 */
export function UltimasHorizontal({ items }: { items: ArticleLite[] }) {
  if (items.length === 0) return null;

  return (
    <div className="scroll-x -mx-4 flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:hidden">
      {items.map((article) => (
        <article
          key={article.id}
          className="w-64 shrink-0 snap-start overflow-hidden rounded-xl border border-line bg-background transition-shadow hover:shadow-card-hover"
        >
          <Link
            href={`/noticia/${article.slug}`}
            tabIndex={-1}
            aria-hidden
            className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <NewsImage
              src={article.image?.url}
              alt={article.image?.alt ?? ""}
              className="aspect-[16/9] w-full"
              sizes="256px"
            />
          </Link>
          <div className="p-3">
            <div className="flex items-center justify-between gap-2">
              {article.category ? (
                <Badge variant="category" size="sm">
                  {article.category.name}
                </Badge>
              ) : (
                <span aria-hidden />
              )}
              <time
                dateTime={article.originalPublishedAt ?? article.publishedAt}
                className="shrink-0 text-[10px] font-semibold text-ink-faint"
              >
                {timeAgoPtBR(article.originalPublishedAt ?? article.publishedAt)}
              </time>
            </div>
            <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-ink">
              <Link
                href={`/noticia/${article.slug}`}
                onClick={() =>
                  trackEvent("article_click", {
                    articleId: article.id,
                    payload: { context: "ultimas_horizontal" },
                  })
                }
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {article.title}
              </Link>
            </h3>
          </div>
        </article>
      ))}
    </div>
  );
}

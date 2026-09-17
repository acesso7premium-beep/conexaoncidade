import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDatePtBR, formatDateTimePtBR, formatTimePtBR } from "@/lib/format";
import type { ArticleDetail } from "@/lib/types/content";

export interface ArticleHeaderProps {
  article: ArticleDetail;
  hasUpdates: boolean;
}

/** Cabeçalho editorial — chapéu, título, subtítulo e metadados (seção 14). */
export function ArticleHeader({ article, hasUpdates }: ArticleHeaderProps) {
  const published = new Date(article.publishedAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasUpdated =
    hasUpdates || (updated !== null && updated.getTime() - published.getTime() > 60_000);

  return (
    <header>
      <div className="flex flex-wrap items-center gap-1.5">
        {article.chapeu && (
          <Badge variant="category" size="md">
            {article.chapeu}
          </Badge>
        )}
        {article.city && (
          <Link href={`/${article.city.slug}`}>
            <Badge variant="neutral" size="md" className="transition-colors hover:bg-primary hover:text-white">
              {article.city.name}
            </Badge>
          </Link>
        )}
        {article.category && article.chapeu !== article.category.name && (
          <Link href={`/categoria/${article.category.slug}`}>
            <Badge variant="neutral" size="md" className="transition-colors hover:bg-primary hover:text-white">
              {article.category.name}
            </Badge>
          </Link>
        )}
      </div>

      <h1 className="mt-3 font-editorial text-2xl font-bold leading-tight text-ink md:text-4xl">
        {article.title}
      </h1>

      {article.subtitle && (
        <p className="mt-3 font-editorial text-base leading-relaxed text-ink-soft md:text-xl">
          {article.subtitle}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-line py-3 text-xs text-ink-soft">
        {article.author && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="font-bold text-primary-dark">
              Por
            </span>
            <Link
              href={`/autor/${article.author.slug}`}
              className="font-bold text-ink hover:text-primary-dark hover:underline"
            >
              {article.author.name}
            </Link>
          </span>
        )}
        <span className="flex items-center gap-1.5" title="Data e hora da publicação">
          <CalendarDays className="size-3.5 text-ink-faint" aria-hidden />
          <time dateTime={article.publishedAt}>
            {formatDateTimePtBR(
              article.originalPublishedAt ?? article.publishedAt
            )}
          </time>
        </span>
        {article.originalPublishedAt && (
          <span className="text-ink-faint">
            Publicada no portal em {formatDatePtBR(article.publishedAt)}
          </span>
        )}
        {wasUpdated && updated && (
          <span className="flex items-center gap-1.5 font-semibold text-primary-dark">
            <Clock className="size-3.5" aria-hidden />
            <time dateTime={updated.toISOString()}>
              Atualizada em {formatDatePtBR(updated)} às {formatTimePtBR(updated)}
            </time>
          </span>
        )}
      </div>
    </header>
  );
}

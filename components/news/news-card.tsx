import Link from "next/link";
import { Clock } from "lucide-react";
import { NewsImage } from "@/components/news/news-image";
import { Badge } from "@/components/ui/badge";
import { formatTimePtBR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ArticleLite } from "@/lib/types/content";

export interface NewsCardProps {
  article: ArticleLite;
  /** default: vertical com imagem · overlay: texto sobre imagem · compact: linha de feed · list: com thumbnail */
  variant?: "default" | "overlay" | "compact" | "list";
  className?: string;
  imageClassName?: string;
}

/** Card de notícia — hierarquia editorial clara nos quatro formatos. */
export function NewsCard({
  article,
  variant = "default",
  className,
  imageClassName,
}: NewsCardProps) {
  if (variant === "list") {
    return (
      <article className={cn("group flex gap-3 py-3", className)}>
        <time
          dateTime={article.originalPublishedAt ?? article.publishedAt}
          className="w-11 shrink-0 pt-0.5 text-right text-sm font-bold tabular-nums text-ink"
        >
          {formatTimePtBR(article.originalPublishedAt ?? article.publishedAt)}
        </time>
        <Link
          href={`/noticia/${article.slug}`}
          tabIndex={-1}
          aria-hidden
          className="shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <NewsImage
            src={article.image?.url}
            alt={article.image?.alt ?? ""}
            className={cn("size-[4.5rem] rounded-lg", imageClassName)}
            sizes="96px"
            imgClassName="transition-transform duration-300 group-hover:scale-105"
          />
        </Link>
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            {article.chapeu && (
              <Badge variant="category" size="sm">{article.chapeu}</Badge>
            )}
            {article.city && (
              <Badge variant="neutral" size="sm">{article.city.name}</Badge>
            )}
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-cnc-red">
            <Link
              href={`/noticia/${article.slug}`}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {article.title}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-xs text-ink-faint">
            {article.category?.name}
          </p>
        </div>
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className={cn("group flex gap-3 py-3", className)}>
        <time
          dateTime={article.originalPublishedAt ?? article.publishedAt}
          className="w-11 shrink-0 pt-0.5 text-right text-sm font-bold tabular-nums text-ink"
        >
          {formatTimePtBR(article.originalPublishedAt ?? article.publishedAt)}
        </time>
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-cnc-red">
            <Link href={`/noticia/${article.slug}`} className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              {article.title}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-xs text-ink-faint">
            {[article.chapeu, article.category?.name, article.city?.name]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </article>
    );
  }

  if (variant === "overlay") {
    return (
      <article className={cn("group relative overflow-hidden rounded-xl", className)}>
        <Link
          href={`/noticia/${article.slug}`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          tabIndex={-1}
          aria-hidden
        >
          <NewsImage
            src={article.image?.url}
            alt={article.image?.alt ?? ""}
            className={cn("aspect-[4/3]", imageClassName)}
            imgClassName="transition-transform duration-300 group-hover:scale-105"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent"
            aria-hidden
          />
        </Link>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
          <div className="pointer-events-auto flex flex-wrap gap-1.5">
            {article.chapeu && (
              <Badge variant="overlay" size="sm">{article.chapeu}</Badge>
            )}
            {article.city && (
              <Badge variant="overlay" size="sm">{article.city.name}</Badge>
            )}
          </div>
          <h3 className="mt-2 line-clamp-3 font-editorial text-base font-bold leading-snug text-white md:text-lg">
            <Link
              href={`/noticia/${article.slug}`}
              className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {article.title}
            </Link>
          </h3>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-white/80">
            <Clock className="size-3" aria-hidden />
            <time dateTime={article.originalPublishedAt ?? article.publishedAt}>
              {formatTimePtBR(article.originalPublishedAt ?? article.publishedAt)}
            </time>
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className={cn("group", className)}>
      <Link
        href={`/noticia/${article.slug}`}
        className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        tabIndex={-1}
        aria-hidden
      >
        <NewsImage
          src={article.image?.url}
          alt={article.image?.alt ?? ""}
          className={cn("aspect-[16/9] rounded-lg", imageClassName)}
          imgClassName="transition-transform duration-300 group-hover:scale-105"
        />
      </Link>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {article.chapeu && (
          <Badge variant="category" size="sm">{article.chapeu}</Badge>
        )}
        {article.city && (
          <Badge variant="neutral" size="sm">{article.city.name}</Badge>
        )}
      </div>
      <h3 className="mt-2 line-clamp-3 font-editorial text-base font-bold leading-snug text-ink group-hover:text-cnc-red md:text-lg">
        <Link
          href={`/noticia/${article.slug}`}
          className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {article.title}
        </Link>
      </h3>
      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink-faint">
        <Clock className="size-3" aria-hidden />
        <time dateTime={article.originalPublishedAt ?? article.publishedAt}>
          {formatTimePtBR(article.originalPublishedAt ?? article.publishedAt)}
        </time>
        {article.readingTimeMin && (
          <span aria-hidden>· {article.readingTimeMin} min de leitura</span>
        )}
      </p>
    </article>
  );
}

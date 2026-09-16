import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  /** Gera o href de cada página (deve preservar query strings necessárias). */
  hrefBuilder: (page: number) => string;
  className?: string;
}

function pageWindow(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result: (number | "…")[] = [];
  let previous = 0;
  for (const page of sorted) {
    if (page - previous > 1) result.push("…");
    result.push(page);
    previous = page;
  }
  return result;
}

/** Paginação acessível com janela de páginas e setas. */
export function Pagination({
  currentPage,
  totalPages,
  hrefBuilder,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const itemClasses =
    "inline-flex size-9 items-center justify-center rounded-lg text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  return (
    <nav
      aria-label="Paginação"
      className={cn("flex flex-wrap items-center justify-center gap-1", className)}
    >
      {currentPage > 1 ? (
        <Link
          href={hrefBuilder(currentPage - 1)}
          aria-label="Página anterior"
          className={cn(itemClasses, "border border-line bg-background text-ink hover:border-primary hover:text-primary-dark")}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
      ) : (
        <span
          aria-hidden
          className={cn(itemClasses, "border border-line bg-surface text-ink-faint opacity-60")}
        >
          <ChevronLeft className="size-4" />
        </span>
      )}

      {pageWindow(currentPage, totalPages).map((page, index) =>
        page === "…" ? (
          <span key={`ellipsis-${index}`} className="px-1 text-ink-faint" aria-hidden>
            …
          </span>
        ) : (
          <Link
            key={page}
            href={hrefBuilder(page)}
            aria-label={`Página ${page}`}
            aria-current={page === currentPage ? "page" : undefined}
            className={cn(
              itemClasses,
              page === currentPage
                ? "bg-primary text-white"
                : "text-ink-soft hover:bg-surface hover:text-ink"
            )}
          >
            {page}
          </Link>
        )
      )}

      {currentPage < totalPages ? (
        <Link
          href={hrefBuilder(currentPage + 1)}
          aria-label="Próxima página"
          className={cn(itemClasses, "border border-line bg-background text-ink hover:border-primary hover:text-primary-dark")}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span
          aria-hidden
          className={cn(itemClasses, "border border-line bg-surface text-ink-faint opacity-60")}
        >
          <ChevronRight className="size-4" />
        </span>
      )}
    </nav>
  );
}

import { ChevronRight } from "lucide-react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

/** Trilha de navegação acessível (nav aria-label + aria-current). */
export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-ink-soft">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.href ?? item.label}-${index}`} className="flex items-center gap-1">
              {isLast ? (
                <span aria-current="page" className="font-semibold text-ink">
                  {item.label}
                </span>
              ) : item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-primary-dark hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span>{item.label}</span>
              )}
              {!isLast && (
                <ChevronRight className="size-3 text-ink-faint" aria-hidden />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

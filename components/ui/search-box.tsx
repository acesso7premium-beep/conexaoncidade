import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/lib/config";

export interface SearchBoxProps {
  className?: string;
  autoFocus?: boolean;
  initialQuery?: string;
}

/**
 * Busca rápida — submete para /busca?q=...
 * Fase 7 conectará busca semântica com IA (arquitetura em lib/providers).
 */
export function SearchBox({ className, autoFocus = false, initialQuery }: SearchBoxProps) {
  return (
    <form role="search" action="/busca" className={cn("relative", className)}>
      <label htmlFor="busca-portal" className="sr-only">
        Buscar no portal
      </label>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
        aria-hidden
      />
      <input
        id="busca-portal"
        type="search"
        name="q"
        defaultValue={initialQuery}
        autoFocus={autoFocus}
        placeholder={siteConfig.searchPlaceholder}
        autoComplete="off"
        className="h-10 w-full rounded-full border border-line bg-surface pl-9 pr-4 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:bg-background focus:outline-2 focus:outline-offset-1 focus:outline-primary"
      />
    </form>
  );
}

"use client";
import { useLang } from "@/lib/i18n/client";
import { useRef } from "react";
import { Search } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/lib/config";

export interface SearchBoxProps {
  className?: string;
  autoFocus?: boolean;
  initialQuery?: string;
  placeholder?: string;
  /** Origem da busca ("menu" | "header" | "pagina") — sem termos (LGPD). */
  source?: string;
}

/**
 * Busca rápida — submete para /busca?q=...
 * Fase 7 conectará busca semântica com IA (arquitetura em lib/providers).
 */
export function SearchBox({ className, autoFocus = false, initialQuery, placeholder, source = "pagina" }: SearchBoxProps) {
  const { t } = useLang();
  const openedRef = useRef(false);
  return (
    <form
      role="search"
      action="/busca"
      className={cn("relative", className)}
      onSubmit={() => trackEvent("search_query", { payload: { source } })}
    >
      <label htmlFor="busca-portal" className="sr-only">
        Buscar no portal
      </label>
      <input
        id="busca-portal"
        type="search"
        name="q"
        defaultValue={initialQuery}
        autoFocus={autoFocus}
        onFocus={() => {
          if (openedRef.current) return;
          openedRef.current = true;
          trackEvent("search_open", { payload: { source } });
        }}
        placeholder={placeholder ?? t("busca.placeholder")}
        autoComplete="off"
        className="h-10 w-full rounded-full border border-line bg-surface pl-4 pr-12 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:bg-background focus:outline-2 focus:outline-offset-1 focus:outline-primary"
      />
      <button
        type="submit"
        aria-label="Buscar"
        className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-black transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
      >
        <Search className="size-4" aria-hidden />
      </button>
    </form>
  );
}

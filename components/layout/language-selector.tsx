"use client";

/**
 * SELETOR GLOBAL POR|ING|ESP — cabeçalho (top bar), imediatamente
 * antes de Área de Membros. Nas páginas de notícia vira o navegador
 * de versões do artigo (sem controles duplicados).
 */

import Link from "next/link";
import { LANGS, LANG_LABELS, type Lang } from "@/lib/i18n/dictionaries";
import { setLang, useArticleLangLinks, useLang } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const HINTS: Record<Lang, string> = {
  "pt-BR": "Português (original)",
  en: "English",
  es: "Español",
};

export function LanguageSelector({ className }: { className?: string }) {
  const { lang } = useLang();
  const article = useArticleLangLinks();

  const pick = (l: Lang) => {
    setLang(l);
  };

  return (
    <div
      role="group"
      aria-label="Idioma do portal"
      className={cn("flex items-center gap-0.5", className)}
    >
      {LANGS.map((l) => {
        const active = article ? article.currentLang === l : lang === l;
        const href =
          article && l !== article.currentLang
            ? l === "pt-BR"
              ? article.ptUrl
              : l === "en"
                ? article.enUrl
                : article.esUrl
            : undefined;

        const base = cn(
          "rounded px-1.5 py-0.5 text-[10px] font-bold leading-4 tracking-wide transition-colors sm:px-2 sm:text-xs",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
        );
        const classes = cn(
          base,
          active
            ? "bg-black text-primary"
            : "text-black/70 hover:bg-black/10 hover:text-black"
        );

        if (href) {
          return (
            <Link key={l} href={href} title={HINTS[l]} aria-label={`${LANG_LABELS[l]} — ${HINTS[l]}`} className={classes}>
              {LANG_LABELS[l]}
            </Link>
          );
        }
        return (
          <button
            key={l}
            type="button"
            aria-pressed={active}
            title={HINTS[l]}
            aria-label={`${LANG_LABELS[l]} — ${HINTS[l]}`}
            onClick={() => pick(l)}
            className={classes}
          >
            {LANG_LABELS[l]}
          </button>
        );
      })}
    </div>
  );
}

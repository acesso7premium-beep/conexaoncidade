/**
 * SELETOR DE IDIOMAS (seções 20/50/51) — links REAIS para as versões.
 * PT sempre presente (fonte). EN/ES vinculam à tradução publicada
 * quando existir; senão mostram estado "sem tradução" (nunca quebram).
 */
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface LanguageSwitcherProps {
  ptUrl?: string;
  enUrl?: string | null;
  esUrl?: string | null;
  currentLang?: "pt-BR" | "en" | "es";
  className?: string;
}

export function LanguageSwitcher({
  ptUrl,
  enUrl,
  esUrl,
  currentLang = "pt-BR",
  className,
}: LanguageSwitcherProps) {
  const items = [
    {
      code: "pt-BR" as const,
      label: "POR",
      href: ptUrl ?? null,
      hint: "Português (original)",
    },
    {
      code: "en" as const,
      label: "ENG",
      href: enUrl ?? null,
      hint: enUrl ? "English version" : "Tradução ainda não gerada",
    },
    {
      code: "es" as const,
      label: "ESP",
      href: esUrl ?? null,
      hint: esUrl ? "Versión en español" : "Traducción aún no generada",
    },
  ];

  return (
    <div
      className={cn("language-switcher flex items-center gap-1", className)}
      role="group"
      aria-label="Idioma da notícia"
    >
      {items.map((item) => {
        const active = item.code === currentLang;
        const base = "rounded-md px-2 py-1 text-[11px] font-bold";
        if (active) {
          return (
            <span
              key={item.code}
              aria-current="true"
              title={item.hint}
              className={cn(base, "bg-navy text-white")}
            >
              {item.label}
            </span>
          );
        }
        if (item.href) {
          return (
            <Link
              key={item.code}
              href={item.href}
              title={item.hint}
              className={cn(
                base,
                "border border-line bg-surface text-ink transition-colors hover:border-primary hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
              )}
            >
              {item.label}
            </Link>
          );
        }
        return (
          <span
            key={item.code}
            title={item.hint}
            aria-disabled="true"
            className={cn(
              base,
              "cursor-not-allowed border border-line bg-surface text-ink-faint opacity-60"
            )}
          >
            {item.label}
          </span>
        );
      })}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useNav } from "@/components/layout/nav-context";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n/client";

const TABS = [
  { key: "nav.inicio", href: "/", active: true },
  { key: "nav.ultimas", href: "/ultimas", active: false },
  { key: "nav.cotia", href: "/cotia", active: false },
  { key: "nav.regiao", href: "/regiao", active: false },
];

/**
 * Abas da home (mobile, Fase 4) — Início / Últimas / Cotia / Região / +.
 * O "+" abre o menu completo (editorias, Rede Conexão, área de membros).
 */
export function HomeTabs() {
  const { setMenuOpen } = useNav();
  const { t } = useLang();

  return (
    <nav
      aria-label={t("nav.secoes")}
      className="scroll-x -mx-4 flex gap-2 overflow-x-auto px-4 md:hidden"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            tab.active
              ? "bg-primary text-black"
              : "border border-line bg-background text-ink-soft hover:border-primary hover:text-primary-dark"
          )}
        >
          {t(tab.key)}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => setMenuOpen(true)}
        className={cn(
          "shrink-0 rounded-full bg-surface-strong px-3.5 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-surface",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        )}
      >
        + Editorias
      </button>
    </nav>
  );
}

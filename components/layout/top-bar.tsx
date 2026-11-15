"use client";

import Link from "next/link";
import { MapPin } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { formatLongDatePtBR } from "@/lib/format";
import { siteConfig } from "@/lib/config";
import { LanguageSelector } from "@/components/layout/language-selector";
import { useLang } from "@/lib/i18n/client";

/**
 * CAMADA 1 — Barra superior laranja.
 * Esquerda: cidade atual + data. Direita: Acessibilidade, Modo escuro, Conexões, Entrar.
 * A cidade refletirá a preferência "Minha Cidade" quando houver sincronização (Fase 10).
 */
export function TopBar() {
  const today = formatLongDatePtBR(new Date());
  const { t } = useLang();
  return (
    <div className="bg-primary text-black">
      <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="flex shrink-0 items-center gap-1 font-bold uppercase tracking-wide">
            <MapPin className="size-3.5" aria-hidden />
            {siteConfig.defaultCity.name}, {siteConfig.defaultCity.state}
          </span>
          <span aria-hidden className="hidden text-black/50 sm:inline">•</span>
          <time className="hidden truncate text-black/80 sm:inline">{today}</time>
        </div>
        <nav aria-label="Atalhos do portal" className="flex items-center gap-3 text-xs font-semibold">
          <Link href="/acessibilidade" className="hidden hover:underline sm:inline">
            {t("nav.acessibilidade")}
          </Link>
          <ThemeToggle />
          <LanguageSelector />
          <Link
            href="https://id.conexaonacidade.com.br/login?next=%2Fminha-conexao"
            className="rounded-full bg-black/10 px-2 py-1 font-bold hover:bg-black/20 sm:px-3"
          >
            {t("nav.membros")}
          </Link>
        </nav>
      </div>
    </div>
  );
}

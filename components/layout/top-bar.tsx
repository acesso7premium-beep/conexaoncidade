"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { formatLongDatePtBR } from "@/lib/format";
import { siteConfig } from "@/lib/config";
import { LanguageSelector } from "@/components/layout/language-selector";
import { useLang } from "@/lib/i18n/client";

/**
 * CAMADA 1 — Barra superior laranja (amarelo da identidade V3 #FFC20A).
 * Esquerda: cidade atual + data. Direita: Acessibilidade, Modo escuro, Conexões, Entrar.
 * A cidade refletirá a preferência "Minha Cidade" quando houver sincronização (Fase 10).
 *
 * FLOATING BAR — GLOBAL-101 FASE E (FRENTE 2), CSS-first:
 * este componente apenas alterna [data-topbar-scrolled] no wrapper
 * (listener passivo + rAF). TODO o visual do estado flutuante (fixed,
 * altura 44px, cantos 16px, margens laterais, sombra, alvos 44x44) vive
 * em app/globals.css. O <div class="topbar-spacer"> mantém a altura do
 * header quando a barra vira fixed — zero salto de layout.
 * No topo da página a aparência é EXATAMENTE a original (faixa inteira, h-9).
 */
export function TopBar() {
  const today = formatLongDatePtBR(new Date());
  const { t } = useLang();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const scrolled = window.scrollY > 8;
      if (el.dataset.topbarScrolled !== String(scrolled)) {
        el.dataset.topbarScrolled = String(scrolled);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div ref={wrapRef} className="topbar-sticky bg-primary text-black">
        <div className="topbar-inner mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4">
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
      <div className="topbar-spacer" aria-hidden />
    </>
  );
}

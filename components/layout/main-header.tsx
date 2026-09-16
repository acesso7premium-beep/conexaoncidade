"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { useNav } from "@/components/layout/nav-context";
import { IconButton } from "@/components/ui/icon-button";
import { SearchBox } from "@/components/ui/search-box";
import { siteConfig } from "@/lib/config";

/**
 * CAMADA 2 — Logo, slogan e busca central.
 * A logo é tipográfica (marca provisória do design system); o arquivo
 * visual definitivo substitui sem alterar estrutura.
 */
export function MainHeader() {
  const { setMenuOpen } = useNav();

  return (
    <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 md:gap-6">
      <div className="md:hidden">
        <IconButton
          aria-label="Abrir menu"
          onClick={() => setMenuOpen(true)}
          className="border border-line"
        >
          <Menu className="size-5" aria-hidden />
        </IconButton>
      </div>

      <Link
        href="/"
        className="group shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        <span className="block font-editorial text-xl font-bold leading-none tracking-tight text-ink md:text-3xl">
          CONEXÃO{" "}
          <span className="text-primary group-hover:text-primary-dark">
            NA CIDADE
          </span>
        </span>
        <span className="mt-1 hidden text-[11px] italic leading-tight text-ink-soft sm:block md:text-xs">
          {siteConfig.slogan}
        </span>
      </Link>

      <SearchBox className="hidden flex-1 md:block md:max-w-xl" />

      <div className="ml-auto md:ml-0">
        <Link
          href="/ultimas"
          className="hidden items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary-dark hover:underline lg:flex"
        >
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
          Ao vivo agora
        </Link>
      </div>
    </div>
  );
}

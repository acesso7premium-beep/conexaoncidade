"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu, Search, UserRound } from "lucide-react";
import { useNav } from "@/components/layout/nav-context";
import { IconButton } from "@/components/ui/icon-button";
import { SearchBox } from "@/components/ui/search-box";

/**
 * CAMADA 2 — Logo oficial (CNC V3), busca central e status Ao Vivo.
 * Desktop: 09 — Logo Versão Horizontal Fundo Branco.
 * Mobile:  05 — Logo Ícone Fundo Branco + texto (sem overflow horizontal).
 */
export function MainHeader() {
  const { setMenuOpen } = useNav();

  return (
    <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 md:gap-6 md:py-4">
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
        className="group flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cnc-red"
      >
        {/* Mobile: ícone oficial (05) */}
        <Image
          src="/brand/icon/icone-fundo-branco.webp"
          alt=""
          width={44}
          height={44}
          className="size-9 shrink-0 md:hidden"
          priority
        />
        {/* Desktop: versão horizontal oficial (09) */}
        <Image
          src="/brand/logo/logo-horizontal-fundo-branco.webp"
          alt="Conexão na Cidade"
          width={260}
          height={87}
          className="hidden h-12 w-auto md:block"
          priority
        />
        <span className="min-w-0 truncate text-base font-bold leading-tight text-ink md:hidden">
          Conexão na Cidade
        </span>
      </Link>

      <SearchBox className="hidden flex-1 md:block md:max-w-xl" />

      <div className="ml-auto flex items-center gap-1 md:ml-0">
        <Link
          href="/busca"
          aria-label="Buscar"
          className="flex size-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
        >
          <Search className="size-5" aria-hidden />
        </Link>
        <Link
          href="https://id.conexaonacidade.com.br/login?next=%2Fminha-conexao"
          aria-label="Área de membros"
          className="flex size-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
        >
          <UserRound className="size-5" aria-hidden />
        </Link>
        <Link
          href="/agora"
          className="hidden items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-cnc-red hover:underline lg:flex"
        >
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-cnc-red opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-cnc-red" />
          </span>
          Ao vivo agora
        </Link>
      </div>
    </div>
  );
}

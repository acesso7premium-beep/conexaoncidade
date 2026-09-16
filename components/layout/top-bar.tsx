import Link from "next/link";
import { MapPin } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { formatLongDatePtBR } from "@/lib/format";
import { siteConfig } from "@/lib/config";

/**
 * CAMADA 1 — Barra superior laranja.
 * Esquerda: cidade atual + data. Direita: Acessibilidade, Modo escuro, Conexões, Entrar.
 * A cidade refletirá a preferência "Minha Cidade" quando houver sincronização (Fase 10).
 */
export function TopBar() {
  const today = formatLongDatePtBR(new Date());
  return (
    <div className="bg-primary text-white">
      <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="flex shrink-0 items-center gap-1 font-bold uppercase tracking-wide">
            <MapPin className="size-3.5" aria-hidden />
            {siteConfig.defaultCity.name}, {siteConfig.defaultCity.state}
          </span>
          <span aria-hidden className="hidden text-white/50 sm:inline">•</span>
          <time className="hidden truncate text-white/90 sm:inline">{today}</time>
        </div>
        <nav aria-label="Atalhos do portal" className="flex items-center gap-3 text-xs font-semibold">
          <Link href="/acessibilidade" className="hidden hover:underline sm:inline">
            Acessibilidade
          </Link>
          <ThemeToggle />
          <Link href="/conexoes" className="hover:underline">
            Conexões
          </Link>
          <Link
            href="/minha-conexao"
            className="rounded-full bg-white/15 px-3 py-1 font-bold hover:bg-white/25"
          >
            Entrar
          </Link>
        </nav>
      </div>
    </div>
  );
}

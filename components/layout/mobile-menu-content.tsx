"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  MapPin,
  Newspaper,
  Store,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { SearchBox } from "@/components/ui/search-box";
import { trackEvent } from "@/lib/analytics/track";
import { RedeConexao } from "@/components/layout/rede-conexao";
import { menuItems, menuShortcuts, siteConfig } from "@/lib/config";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n/client";

const SHORTCUT_ICONS: Record<string, LucideIcon> = {
  Newspaper,
  MapPin,
  Store,
  CalendarDays,
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href);
}

/**
 * CONTEÚDO DA GAVETA MOBILE (Fase 1 do redesign mobile-first).
 *
 * Ordem: marca + localização → busca universal → atalhos 2x2 →
 * editorias compactadas ("+ Editorias" expansível) → REDE CONEXÃO
 * (grid 2 colunas dinâmico) → ÁREA DE MEMBROS.
 *
 * Estado autenticado ("Minha área": avatar, primeiro nome, atalhos da
 * conta) entra quando o SSO Conexão ID existir — hoje o menu é honesto
 * e mostra apenas o estado anônimo, sem mock.
 */
export function MobileMenuContent({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useLang();
  const pathname = usePathname();
  const [editoriasOpen, setEditoriasOpen] = useState(false);

  // Editorias compactadas: 4 principais fixas + demais sob "+ Editorias".
  const primary = menuItems.slice(0, 4);
  const extra = menuItems.slice(4);

  const editorialLink = (href: string, label: string) => (
    <Link
      key={href}
      href={href}
      onClick={onNavigate}
      className={cn(
        "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
        isActive(pathname, href)
          ? "bg-primary-soft text-black"
          : "text-ink hover:bg-surface",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-6">
      {/* Marca + localização */}
      <div>
        <div className="flex items-center gap-3">
          <Image
            src="/brand/icon/icone-fundo-branco.webp"
            alt=""
            width={44}
            height={44}
            className="size-10 shrink-0"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-ink">
              Conexão na Cidade
            </p>
            <p className="flex items-center gap-1 text-xs font-bold text-ink-soft">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {siteConfig.defaultCity.name}/{siteConfig.defaultCity.state}
            </p>
          </div>
        </div>
        <p className="mt-2 text-xs font-medium text-ink-faint">
          Notícias • Serviços • Pessoas • Negócios • Oportunidades
        </p>
      </div>

      {/* Busca universal */}
      <div>
        <SearchBox placeholder={siteConfig.menuSearchPlaceholder} source="menu" />
        <p className="mt-1.5 text-[11px] leading-snug text-ink-faint">
          Busque por notícias, empresas, serviços, eventos, endereços...
        </p>
      </div>

      {/* Atalhos principais 2x2 */}
      <nav aria-label="Atalhos principais" className="grid grid-cols-2 gap-2">
        {menuShortcuts.map((shortcut) => {
          const Icon = SHORTCUT_ICONS[shortcut.icon] ?? Store;
          return (
            <Link
              key={shortcut.label}
              href={shortcut.href}
              onClick={onNavigate}
              className={cn(
                "group flex min-h-24 flex-col justify-center gap-1.5 rounded-xl border border-line bg-background p-3 transition-all",
                "hover:border-primary/60 active:scale-[0.98] active:bg-surface",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              )}
            >
              <span
                aria-hidden
                className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-ink transition-colors group-hover:bg-primary"
              >
                <Icon className="size-5" />
              </span>
              <span className="text-sm font-bold leading-tight text-ink">
                {shortcut.label}
              </span>
              <span className="text-[11px] leading-snug text-ink-faint">
                {shortcut.description}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Editorias compactadas */}
      <nav aria-label={t("label.editorias")} className="space-y-1">
        {primary.map((item) => editorialLink(item.href, item.label))}
        <button
          type="button"
          aria-expanded={editoriasOpen}
          aria-controls="editorias-extra"
          onClick={() => setEditoriasOpen((v) => !v)}
          className={cn(
            "flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm font-bold text-ink",
            "transition-colors hover:bg-surface",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          )}
        >
          {editoriasOpen ? t("label.editorias") : "+ " + t("label.editorias")}
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-300",
              editoriasOpen && "rotate-180"
            )}
            aria-hidden
          />
        </button>
        <div
          id="editorias-extra"
          className={cn(
            "grid transition-[grid-template-rows] duration-300 ease-in-out",
            editoriasOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          )}
        >
          <div className="overflow-hidden" inert={!editoriasOpen}>
            <div className="space-y-1 pt-1">
              {extra.map((item) => editorialLink(item.href, item.label))}
            </div>
          </div>
        </div>
      </nav>

      {/* REDE CONEXÃO */}
      <section aria-label={t("label.rede_conexao")}>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">
          {t("label.rede_conexao")}
        </p>
        <RedeConexao onNavigate={onNavigate} />
      </section>

      {/* Área de membros */}
      <section aria-label={t("label.area_de_membros")} className="border-t border-line pt-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">
          Área de membros
        </p>
        <Link
          href="https://id.conexaonacidade.com.br/login?next=%2Fminha-conexao"
          onClick={() => {
            trackEvent("member_area_click", { payload: { action: "login" } });
            onNavigate();
          }}
          className={cn(
            "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-black",
            "transition-colors hover:bg-primary-dark active:scale-[0.99]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
          )}
        >
          <UserRound className="size-4" aria-hidden />
          Entrar / Login na sua Conta Conexão
        </Link>
        <Link
          href="/minha-conexao"
          onClick={() => {
            trackEvent("member_area_click", { payload: { action: "signup" } });
            onNavigate();
          }}
          className={cn(
            "mt-2 flex min-h-12 flex-col items-center justify-center rounded-xl border border-line bg-background px-3",
            "transition-colors hover:bg-surface",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          )}
        >
          <span className="text-sm font-bold text-ink">
            Criar minha conta Conexão
          </span>
          <span className="text-[11px] text-ink-faint">
            Gratuito e com benefícios
          </span>
        </Link>
      </section>
    </div>
  );
}

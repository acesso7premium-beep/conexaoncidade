"use client";

import Link from "next/link";
import {
  BookOpen,
  Building2,
  GraduationCap,
  Search,
  ShoppingBag,
  Store,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { getActiveNetworkServices } from "@/lib/config";
import { trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";

const NETWORK_ICONS: Record<string, LucideIcon> = {
  Trophy,
  ShoppingBag,
  Search,
  UserRound,
  Users,
  GraduationCap,
  Building2,
  BookOpen,
  Store,
};

/** Mesma paleta V3 dos chips de atalho (editorial-nav) — sem arco-íris. */
const NETWORK_COLORS: Record<string, string> = {
  orange: "bg-primary text-black",
  navy: "bg-navy text-white",
  green: "bg-surface-strong text-ink",
  blue: "bg-surface-strong text-ink",
  red: "bg-danger text-white",
  purple: "bg-surface-strong text-ink",
  teal: "bg-surface-strong text-ink",
  amber: "bg-surface-strong text-ink",
  rose: "bg-surface-strong text-ink",
};

/**
 * REDE CONEXÃO (seção 8 do prompt) — grid 2 colunas dinâmico a partir de
 * `networkServices` em lib/config: nome, ícone, descrição, URL, cor, ordem
 * e status — novos produtos entram pela configuração, sem redesenhar o menu.
 */
export function RedeConexao({ onNavigate }: { onNavigate: () => void }) {
  const services = getActiveNetworkServices();

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {services.map((service) => {
          const Icon = NETWORK_ICONS[service.icon] ?? Store;
          return (
            <Link
              key={service.slug}
              href={service.href}
              onClick={() => {
                trackEvent("network_service_click", { payload: { service: service.slug } });
                onNavigate();
              }}
              className={cn(
                "group flex min-h-22 flex-col justify-between gap-2 rounded-xl border border-line bg-background p-3 transition-all",
                "hover:border-primary/60 active:scale-[0.98] active:bg-surface",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors group-hover:brightness-95",
                  NETWORK_COLORS[service.color] ?? "bg-surface-strong text-ink"
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold leading-tight text-ink">
                  {service.name}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug text-ink-faint">
                  {service.description}
                </span>
              </span>
            </Link>
          );
        })}
      </div>

      <Link
        href="/servicos"
        onClick={() => {
          trackEvent("network_service_click", { payload: { service: "todos" } });
          onNavigate();
        }}
        className={cn(
          "flex min-h-11 items-center justify-center rounded-xl bg-surface-strong px-3 text-sm font-bold text-ink",
          "transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        )}
      >
        Ver todos os serviços
      </Link>
    </div>
  );
}

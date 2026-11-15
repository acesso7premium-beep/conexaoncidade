"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MapPin, Menu, Network, Search } from "lucide-react";
import { useNav } from "@/components/layout/nav-context";
import { trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";

/**
 * Menu inferior mobile — Início, Explorar, Perto, Conexão, Menu (Fase 2).
 * Touch targets acessíveis (≥44px), safe-area iOS/Android e indicador
 * amarelo de item ativo (seleção ativa = amarelo da identidade V3).
 */
export function BottomNav() {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen } = useNav();

  const items = [
    { label: "Início", href: "/", icon: Home, active: pathname === "/" },
    {
      label: "Explorar",
      href: "/busca",
      icon: Search,
      active: pathname.startsWith("/busca"),
    },
    {
      label: "Perto",
      href: "/perto",
      icon: MapPin,
      active: pathname.startsWith("/perto"),
    },
    {
      label: "Conexão",
      href: "/conexoes",
      icon: Network,
      active: pathname.startsWith("/conexoes"),
    },
  ];

  const itemClasses = (active: boolean) =>
    cn(
      "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors",
      active ? "text-ink" : "text-ink-faint hover:text-ink-soft",
      "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
    );

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            onClick={() =>
              trackEvent("bottom_nav_click", { payload: { item: item.label } })
            }
            className={itemClasses(item.active)}
          >
            <span className="relative">
              <item.icon className="size-5" aria-hidden />
              {item.active && (
                <span
                  aria-hidden
                  className="absolute -bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary"
                />
              )}
            </span>
            {item.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => {
            trackEvent("bottom_nav_click", { payload: { item: "menu" } });
            setMenuOpen(!menuOpen);
          }}
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          className={itemClasses(menuOpen)}
        >
          <span className="relative">
            <Menu className="size-5" aria-hidden />
            {menuOpen && (
              <span
                aria-hidden
                className="absolute -bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary"
              />
            )}
          </span>
          Menu
        </button>
      </div>
    </nav>
  );
}

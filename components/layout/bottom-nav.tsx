"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Menu,
  MapPin,
  Radio,
  Shapes,
} from "lucide-react";
import { useNav } from "@/components/layout/nav-context";
import { cn } from "@/lib/utils";

/**
 * Menu inferior mobile — Início, Agora, Minha Cidade, Serviços, Menu.
 * Touch targets acessíveis (≥44px) e safe-area para iOS.
 */
export function BottomNav() {
  const pathname = usePathname();
  const { setMenuOpen } = useNav();

  const items = [
    { label: "Início", href: "/", icon: Home, active: pathname === "/" },
    { label: "Agora", href: "/agora", icon: Radio, active: pathname.startsWith("/agora") },
    { label: "Minha Cidade", href: "/#minha-cidade", icon: MapPin, active: false },
    { label: "Serviços", href: "/servicos", icon: Shapes, active: pathname.startsWith("/servicos") },
  ];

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
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold",
              item.active ? "text-primary-dark" : "text-ink-faint"
            )}
          >
            <item.icon className="size-5" aria-hidden />
            {item.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-ink-faint"
        >
          <Menu className="size-5" aria-hidden />
          Menu
        </button>
      </div>
    </nav>
  );
}

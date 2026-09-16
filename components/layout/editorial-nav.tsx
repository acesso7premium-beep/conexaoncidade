"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNav } from "@/components/layout/nav-context";
import { Drawer } from "@/components/ui/drawer";
import { Dropdown } from "@/components/ui/dropdown";
import { SearchBox } from "@/components/ui/search-box";
import {
  menuItems,
  NAV_VISIBLE_ITEMS,
  shortcutItems,
  siteConfig,
  type ShortcutItem,
} from "@/lib/config";
import { cn } from "@/lib/utils";

const SHORTCUT_COLORS: Record<ShortcutItem["color"], string> = {
  orange: "bg-primary",
  navy: "bg-navy",
  green: "bg-emerald-600",
  blue: "bg-info",
  red: "bg-danger",
  purple: "bg-purple-700",
  teal: "bg-teal-600",
  amber: "bg-amber-600",
  rose: "bg-rose-600",
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href);
}

/**
 * CAMADA 3 (menu editorial) + CAMADA 4 (atalhos) + gaveta mobile.
 * Menu administrável pelo CMS na Fase 8 (hoje: defaults de lib/config).
 */
export function EditorialNav() {
  const { menuOpen, setMenuOpen } = useNav();
  const pathname = usePathname();

  const visible = menuItems.slice(0, NAV_VISIBLE_ITEMS);
  const overflow = menuItems.slice(NAV_VISIBLE_ITEMS);

  const linkClasses = (href: string) =>
    cn(
      "whitespace-nowrap py-3 text-sm font-semibold transition-colors",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
      isActive(pathname, href)
        ? "text-primary"
        : "text-ink hover:text-primary"
    );

  return (
    <>
      <nav
        aria-label="Menu editorial"
        className="hidden border-t border-line bg-background md:block"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-5 overflow-x-auto px-4">
          {visible.map((item) => (
            <Link key={item.href} href={item.href} className={linkClasses(item.href)}>
              {item.label}
            </Link>
          ))}
          {overflow.length > 0 && (
            <div className="flex items-center gap-1 py-3 text-sm font-semibold">
              <Dropdown
                triggerLabel="Mais"
                items={overflow}
                className="text-ink"
              />
            </div>
          )}
        </div>
      </nav>

      <div className="hidden border-b border-line bg-surface md:block">
        <div className="scroll-x mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2">
          {shortcutItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-85",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                SHORTCUT_COLORS[item.color]
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <div className="space-y-5">
          <SearchBox />
          <nav aria-label="Menu mobile" className="flex flex-col">
            {menuItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-sm font-semibold",
                  isActive(pathname, item.href)
                    ? "bg-primary-soft text-primary-dark"
                    : "text-ink hover:bg-surface"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">
              Conexão
            </p>
            <div className="flex flex-wrap gap-2">
              {shortcutItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-bold text-white",
                    SHORTCUT_COLORS[item.color]
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="border-t border-line pt-4">
            <Link
              href="/minha-conexao"
              onClick={() => setMenuOpen(false)}
              className="block rounded-lg bg-primary px-3 py-2.5 text-center text-sm font-bold text-white hover:bg-primary-dark"
            >
              Entrar na sua Conexão
            </Link>
            <p className="mt-2 text-center text-[11px] text-ink-faint">
              {siteConfig.slogan}
            </p>
          </div>
        </div>
      </Drawer>
    </>
  );
}

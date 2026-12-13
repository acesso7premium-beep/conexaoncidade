"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNav } from "@/components/layout/nav-context";
import { Drawer } from "@/components/ui/drawer";
import { MegaMenu } from "@/components/layout/mega-menu";
import { MobileMenuContent } from "@/components/layout/mobile-menu-content";
import {
  getActiveShortcuts,
  menuItems,
  NAV_VISIBLE_ITEMS,
  type ShortcutItem,
} from "@/lib/config";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n/client";
import { DICTIONARIES, DEFAULT_LANG } from "@/lib/i18n/dictionaries";

function labelKey(label: string): string {
  return "label." + label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
}
function trLabel(lang: string, label: string): string {
  const key = labelKey(label);
  return DICTIONARIES[lang as keyof typeof DICTIONARIES]?.[key]
    ?? DICTIONARIES[DEFAULT_LANG][key] ?? label;
}


/** Paleta V3: amarelo/preto/vermelho + neutros — sem arco-íris. */
const SHORTCUT_COLORS: Record<ShortcutItem["color"], string> = {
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

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href);
}

/**
 * CAMADA 3 (menu editorial desktop) + CAMADA 4 (atalhos) + gaveta mobile.
 * O conteúdo da gaveta vive em MobileMenuContent (busca universal, atalhos,
 * editorias compactadas, REDE CONEXÃO e Área de Membros — Fase 1 do redesign).
 */
export function EditorialNav() {
  const { t, lang } = useLang();
  const { menuOpen, setMenuOpen } = useNav();
  const pathname = usePathname();

  const visible = menuItems.slice(0, NAV_VISIBLE_ITEMS);
  const overflow = menuItems.slice(NAV_VISIBLE_ITEMS);

  const linkClasses = (href: string) =>
    cn(
      "whitespace-nowrap py-3 text-sm font-semibold transition-colors",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
      isActive(pathname, href)
        ? "text-ink shadow-[inset_0_-2px_0_0_var(--primary-orange)]"
        : "text-ink-soft hover:text-ink"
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
              {trLabel(lang, item.label)}
            </Link>
          ))}
          {overflow.length > 0 && (
            <MegaMenu overflowItems={overflow} />
          )}
        </div>
      </nav>

      <div className="hidden border-b border-line bg-surface md:block">
        <div className="scroll-x mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2">
          {getActiveShortcuts().map((item) => (
            <Link
              key={trLabel(lang, item.label)}
              href={item.href}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-opacity hover:opacity-85",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                SHORTCUT_COLORS[item.color]
              )}
            >
              {trLabel(lang, item.label)}
            </Link>
          ))}
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <MobileMenuContent onNavigate={() => setMenuOpen(false)} />
      </Drawer>
    </>
  );
}

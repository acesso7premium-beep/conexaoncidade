"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Lightbulb, MonitorPlay, Briefcase, CalendarDays, Shapes, MapPin, FolderOpen } from "lucide-react";
import { cities, serviceItems } from "@/lib/config";
import { cn } from "@/lib/utils";

export interface MegaMenuProps {
  overflowItems: { label: string; href: string }[];
}

/**
 * MEGA MENU (seção 25) — o "Mais" do menu editorial abre painel
 * organizado: editorias, cidades, serviços, TV, Explica, Agenda e
 * Empregos. Teclado: Escape fecha; clique fora fecha.
 */
export function MegaMenu({ overflowItems }: MegaMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-1 py-3 text-sm font-semibold transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          open ? "text-primary" : "text-ink hover:text-primary"
        )}
      >
        Mais
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Menu completo do portal"
          className="absolute left-0 top-full z-50 mt-1 w-[44rem] max-w-[92vw] rounded-xl border border-line bg-background p-5 shadow-card-hover"
        >
          <div className="grid grid-cols-3 gap-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                Editorias
              </p>
              <ul className="mt-2 space-y-1.5">
                {overflowItems.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      role="menuitem"
                      onClick={close}
                      className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark"
                    >
                      <FolderOpen className="size-3.5" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                Cidades
              </p>
              <ul className="mt-2 space-y-1.5">
                {cities.slice(0, 8).map((city) => (
                  <li key={city.slug}>
                    <Link
                      href={`/${city.slug}`}
                      role="menuitem"
                      onClick={close}
                      className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark"
                    >
                      <MapPin className="size-3.5" aria-hidden />
                      {city.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/cidades" role="menuitem" onClick={close} className="text-xs font-bold text-primary-dark hover:underline">
                    Todas as cidades →
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                Serviços e verticais
              </p>
              <ul className="mt-2 space-y-1.5">
                {serviceItems.slice(0, 5).map((service) => (
                  <li key={service.slug}>
                    <Link
                      href={service.href}
                      role="menuitem"
                      onClick={close}
                      className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark"
                    >
                      <Shapes className="size-3.5" aria-hidden />
                      {service.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/tv" role="menuitem" onClick={close} className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark">
                    <MonitorPlay className="size-3.5" aria-hidden /> Conexão TV
                  </Link>
                </li>
                <li>
                  <Link href="/explica" role="menuitem" onClick={close} className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark">
                    <Lightbulb className="size-3.5" aria-hidden /> Conexão Explica
                  </Link>
                </li>
                <li>
                  <Link href="/agenda" role="menuitem" onClick={close} className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark">
                    <CalendarDays className="size-3.5" aria-hidden /> Agenda
                  </Link>
                </li>
                <li>
                  <Link href="/empregos" role="menuitem" onClick={close} className="flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark">
                    <Briefcase className="size-3.5" aria-hidden /> Empregos
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

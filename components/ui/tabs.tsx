"use client";

import { useCallback, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface Tab {
  id: string;
  label: string;
}

export interface TabsProps {
  tabs: Tab[];
  defaultActiveId?: string;
  /** Modo controlado — quando informado, o componente não guarda estado próprio. */
  activeId?: string;
  onSelect?: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Abas acessíveis (WCAG ARIA tabs): teclas ← → Home End,
 * roving tabindex, aria-selected e aria-controls.
 */
export function Tabs({
  tabs,
  defaultActiveId,
  activeId: controlledId,
  onSelect,
  ariaLabel,
  className,
}: TabsProps) {
  const [internalId, setInternalId] = useState(defaultActiveId ?? tabs[0]?.id);
  const activeId = controlledId ?? internalId;
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activate = useCallback(
    (id: string) => {
      setInternalId(id);
      onSelect?.(id);
    },
    [onSelect]
  );

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      event.preventDefault();
      activate(tabs[next].id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex flex-wrap gap-1 rounded-lg bg-surface p-1",
        className
      )}
    >
      {tabs.map((tab, index) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={active}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => activate(tab.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors md:text-sm",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              active
                ? "bg-background text-primary-dark shadow-card"
                : "text-ink-soft hover:text-ink"
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

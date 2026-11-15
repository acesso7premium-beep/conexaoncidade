"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/**
 * Alternância claro/escuro — sem estado local: o CSS controla qual
 * ícone aparece (Sun no escuro, Moon no claro), sem risco de mismatch.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
      className="relative rounded p-0.5 hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black"
      suppressHydrationWarning
    >
      <Sun className="hidden size-4 dark:block" aria-hidden />
      <Moon className="size-4 dark:hidden" aria-hidden />
    </button>
  );
}

import type { LucideIcon } from "lucide-react";
import { Newspaper } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

/**
 * Estado vazio/erro padrão — a home nunca fica com áreas em branco.
 * Usado quando a API falha ou o conteúdo ainda não foi publicado.
 */
export function EmptyState({
  icon: Icon = Newspaper,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface/60 text-center",
        compact ? "px-4 py-6" : "px-6 py-10",
        className
      )}
    >
      <Icon className="size-7 text-ink-faint" aria-hidden />
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && (
        <p className="max-w-md text-xs leading-relaxed text-ink-soft">
          {description}
        </p>
      )}
      {action}
    </div>
  );
}

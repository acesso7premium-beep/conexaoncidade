import Link from "next/link";
import { formatTimePtBR } from "@/lib/format";
import type { LiveUpdate } from "@/lib/types/content";
import { cn } from "@/lib/utils";

const PRIORITY_BORDER = {
  info: "border-line",
  aviso: "border-warning",
  critico: "border-danger",
} as const;

export interface LiveCardProps {
  update: LiveUpdate;
  className?: string;
}

/** Atualização cronológica do Conexão Agora (AO VIVO). */
export function LiveCard({ update, className }: LiveCardProps) {
  const content = (
    <li className={cn("border-l-2 py-2 pl-3", PRIORITY_BORDER[update.priority], className)}>
      <time
        dateTime={update.time}
        className="text-xs font-bold tabular-nums text-primary-dark"
      >
        {formatTimePtBR(update.time)}
      </time>
      <h3 className="mt-0.5 text-sm font-semibold leading-snug text-ink">
        {update.title}
      </h3>
      {update.description && (
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-soft">
          {update.description}
        </p>
      )}
      <p className="mt-1 truncate text-[11px] uppercase tracking-wide text-ink-faint">
        {[update.city?.name, update.local, update.category?.name]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </li>
  );

  return update.url ? (
    <Link
      href={update.url}
      className="block rounded transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {content}
    </Link>
  ) : (
    content
  );
}

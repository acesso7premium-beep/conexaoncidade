"use client";

import { useEffect, useRef, useState } from "react";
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
  const [imageFailed, setImageFailed] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = imageRef.current;
    if (el && el.complete && el.naturalWidth === 0) setImageFailed(true);
  }, [update.imageUrl]);
  const content = (
    <li className={cn("border-l-2 py-2 pl-3", PRIORITY_BORDER[update.priority], className)}>
      <div className="flex gap-3">
        {update.imageUrl && !imageFailed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={update.imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            ref={imageRef}
            onError={() => setImageFailed(true)}
            className="mt-1 size-14 shrink-0 rounded-md object-cover ring-1 ring-line"
          />
        )}
        <div className="min-w-0 flex-1">
      <time
        dateTime={update.time}
        className="text-xs font-bold tabular-nums text-ink"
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
        </div>
      </div>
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

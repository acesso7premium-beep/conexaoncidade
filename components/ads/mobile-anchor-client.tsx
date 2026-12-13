"use client";

/**
 * Âncora mobile (seção 31) — barra fechável; a veiculação/frequency cap
 * é decidida no servidor (MobileAnchor); aqui só há UI de fechar.
 */
import { useState } from "react";
import { X } from "lucide-react";

export interface MobileAnchorProps {
  href: string;
  fileUrl: string | null;
  alt: string;
  /** PRT 017 — número público permanente do espaço. */
  slotNumber?: number | null;
}

export function MobileAnchorClient({ href, fileUrl, alt, slotNumber }: MobileAnchorProps) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-background p-2 shadow-[0_-4px_16px_rgb(0_0_0/0.15)] lg:hidden">
      <div className="relative mx-auto max-w-2xl">
        <p className="mb-1 text-center text-[9px] font-bold uppercase tracking-[0.18em] text-ink-faint">
          {slotNumber ? `${String(slotNumber).padStart(2, "0")} - Publicidade` : "Publicidade"}
        </p>
        {/* <a> proposital: Link faria 2 GETs por clique (fetch RSC + navegação) e
            prefetch dispararia cliques falsos (P-021.2) */}
        <a
          href={href}
          className="flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {fileUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- criativo externo
            <img
              src={fileUrl}
              alt={alt}
              className="mx-auto h-12 w-auto max-w-full rounded border border-line object-contain"
            />
          ) : (
            <span className="block w-full rounded border border-dashed border-line bg-surface p-3 text-center text-xs font-bold text-ink">
              {alt}
            </span>
          )}
        </a>
        <button
          type="button"
          onClick={() => setClosed(true)}
          aria-label="Fechar anúncio"
          className="absolute -top-1 right-0 flex size-6 items-center justify-center rounded-full bg-surface-strong text-ink-soft transition-colors hover:bg-navy hover:text-white"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      {/* Espaço para conteúdo não ficar atrás da barra */}
      <div className="h-1" aria-hidden />
    </div>
  );
}

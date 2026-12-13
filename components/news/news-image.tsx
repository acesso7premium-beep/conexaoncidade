"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export interface NewsImageProps {
  src?: string | null;
  /** Alt obrigatório — imagem editorial é conteúdo, não decoração. */
  alt: string;
  className?: string;
  imgClassName?: string;
  sizes?: string;
  priority?: boolean;
  credit?: string | null;
}

function isLocalSource(src: string): boolean {
  return src.startsWith("/") || src.startsWith("data:");
}

/**
 * Imagem de notícia — sempre dentro de contêiner relative com proporção
 * definida pelo pai (aspect-*). Sem imagem, renderiza placeholder honesto.
 *
 * URLs EXTERNAS (feeds, importação JSON, fontes oficiais) usam <img> nativo:
 * o otimizador do Next bloqueia hosts não cadastrados em remotePatterns e
 * cadastrar hosts arbitrários enfraqueceria a política de imagens. A imagem
 * original é sempre preservada; otimização com imgproxy (Fase 12+) usará o
 * StorageProvider.
 *
 * Fallback gracioso (homologação 03/10): se a imagem externa falhar
 * (hotlink bloqueado pela fonte), o placeholder honesto substitui o
 * ícone de "imagem quebrada" — nunca esconde o problema dos dados.
 */
export function NewsImage({
  src,
  alt,
  className,
  imgClassName,
  sizes,
  priority = false,
  credit,
}: NewsImageProps) {
  const [failed, setFailed] = useState(false);
  const externalRef = useRef<HTMLImageElement>(null);

  // Imagem externa pode falhar ANTES da hidratação (SSR) — o onError
  // perde a corrida; a checagem no mount cobre esse caso.
  useEffect(() => {
    const el = externalRef.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, [src]);

  const placeholder = (
    <div
      role="img"
      aria-label={alt || "Imagem não disponível"}
      className={cn(
        "flex items-center justify-center border border-line bg-gradient-to-br from-surface-strong to-surface",
        className
      )}
    >
      {/* Placeholder oficial CNC V3 (05 — ícone fundo branco) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/icon/icone-fundo-branco.webp"
        alt=""
        width={48}
        height={48}
        className="size-8 opacity-80 sm:size-10"
        aria-hidden
      />
    </div>
  );

  if (!src || failed) return placeholder;

  const wrapper = (
    <div className={cn("relative overflow-hidden bg-surface-strong", className)}>
      {isLocalSource(src) ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className={cn("object-cover", imgClassName)}
        />
      ) : (
        // Imagem externa: preservada como está (nunca completar/inferir URL).
        // eslint-disable-next-line @next/next/no-img-element -- hosts externos fora do remotePatterns
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          ref={externalRef}
          onError={() => setFailed(true)}
          className={cn("absolute inset-0 size-full object-cover", imgClassName)}
        />
      )}
    </div>
  );

  return credit ? (
    <figure>
      {wrapper}
      <figcaption className="sr-only">{credit}</figcaption>
    </figure>
  ) : (
    wrapper
  );
}

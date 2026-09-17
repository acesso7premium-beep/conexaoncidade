import Image from "next/image";
import { ImageOff } from "lucide-react";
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
  if (!src) {
    return (
      <div
        role="img"
        aria-label={alt || "Imagem não disponível"}
        className={cn(
          "flex items-center justify-center bg-gradient-to-br from-surface-strong to-surface",
          className
        )}
      >
        <ImageOff className="size-6 text-ink-faint" aria-hidden />
      </div>
    );
  }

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

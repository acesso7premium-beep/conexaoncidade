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
}

/**
 * Imagem de notícia — sempre dentro de contêiner relative com proporção
 * definida pelo pai (aspect-*). Sem imagem, renderiza placeholder honesto.
 */
export function NewsImage({
  src,
  alt,
  className,
  imgClassName,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  priority = false,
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
  return (
    <div className={cn("relative overflow-hidden bg-surface-strong", className)}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={cn("object-cover", imgClassName)}
      />
    </div>
  );
}

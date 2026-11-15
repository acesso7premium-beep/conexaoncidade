/**
 * IMAGEM PRINCIPAL (seções 25-27) — hero editorial com legenda e crédito.
 * Sem lazy-loading (acima da dobra — preserva LCP). Nunca substitui a
 * imagem oficial; alt vem de imagem.alt.
 */
import Image from "next/image";
import { NewsImage } from "@/components/news/news-image";
import { cn } from "@/lib/utils";

export interface ArticleHeroProps {
  src?: string | null;
  alt?: string | null;
  caption?: string | null;
  credit?: string | null;
  className?: string;
}

/**
 * Hosts oficiais com remotePatterns no next.config — passam pelo otimizador
 * do Next (WebP + resize) para LCP rápido; demais hosts usam <img> nativo.
 */
const OPTIMIZED_HOSTS = new Set(["cotia.sp.gov.br", "www.cotia.sp.gov.br"]);

function canOptimize(src: string): boolean {
  if (src.startsWith("/") || src.startsWith("data:")) return true;
  try {
    const host = new URL(src).hostname;
    return OPTIMIZED_HOSTS.has(host);
  } catch {
    return false;
  }
}

export function ArticleHero({ src, alt, caption, credit, className }: ArticleHeroProps) {
  if (!src) return null;

  const useOptimizer = canOptimize(src);

  return (
    <figure className={cn("mt-6", className)}>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-surface-strong">
        {useOptimizer ? (
          <Image
            src={src}
            alt={alt ?? ""}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 860px"
            className="object-cover"
          />
        ) : (
          // URL externa (fonte oficial) — <img> nativo com dimensões controladas
          <NewsImage src={src} alt={alt ?? ""} className="h-full w-full" />
        )}
      </div>
      {(caption || credit) && (
        <figcaption className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1 text-[13px] leading-snug text-ink-faint">
          {caption && <span>{caption}</span>}
          {credit && (
            <span className="font-semibold text-ink-soft">
              {caption ? "· " : ""}
              {credit}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

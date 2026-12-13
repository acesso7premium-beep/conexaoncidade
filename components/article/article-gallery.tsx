"use client";

/**
 * GALERIA DA NOTÍCIA (seção 28) — leve, sem dependência pesada.
 * Navegação por teclado (←/→/Esc), touch e botões; sem repetir a hero.
 */
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export interface GalleryImageItem {
  url: string;
  alt?: string | null;
  credit?: string | null;
}

export interface ArticleGalleryProps {
  images: GalleryImageItem[];
  heroUrl?: string | null;
}

export function ArticleGallery({ images, heroUrl }: ArticleGalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Não repete a hero dentro da galeria
  const items = heroUrl
    ? images.filter((img) => img.url !== heroUrl)
    : images;

  const close = useCallback(() => setOpenIndex(null), []);
  const prev = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i + items.length - 1) % items.length)),
    [items.length]
  );
  const next = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i + 1) % items.length)),
    [items.length]
  );

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") prev();
      if (event.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openIndex, close, prev, next]);

  if (items.length === 0) return null;

  const current = openIndex !== null ? items[openIndex] : null;

  return (
    <section aria-label="Galeria de imagens da notícia" className="mt-8">
      <h2 className="font-editorial text-lg font-bold text-ink">Galeria</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((image, index) => (
          <button
            key={image.url}
            type="button"
            onClick={() => setOpenIndex(index)}
            aria-label={`Abrir imagem ${index + 1} da galeria${image.alt ? `: ${image.alt}` : ""}`}
            className="group relative aspect-video overflow-hidden rounded-lg border border-line bg-surface-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem editorial externa */}
            <img
              src={image.url}
              alt={image.alt ?? ""}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </button>
        ))}
      </div>

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={current.alt ?? "Imagem ampliada"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={close}
        >
          <figure className="max-h-[85vh] max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem editorial externa */}
            <img
              src={current.url}
              alt={current.alt ?? ""}
              className="max-h-[75vh] w-auto rounded-lg object-contain"
            />
            {(current.alt || current.credit) && (
              <figcaption className="mt-2 text-center text-sm text-white/85">
                {current.alt}
                {current.credit && (
                  <span className="text-white/60"> · {current.credit}</span>
                )}
              </figcaption>
            )}
          </figure>
          <button
            type="button"
            onClick={prev}
            aria-label="Imagem anterior"
            className="absolute left-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Próxima imagem"
            className="absolute right-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar galeria"
            className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
}

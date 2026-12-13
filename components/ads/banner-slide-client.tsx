"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_SLIDE_INTERVAL_MS,
  slideNextIndex,
  slideShouldAutoRotate,
} from "@/lib/ads/slide-rotation";

export interface BannerSlideItem {
  key: string;
  image: string;
  alt: string;
  href: string;
  width: number | null;
  height: number | null;
}

/**
 * BANNER SLIDE ROTATIVO (PRT 020 A2) — cliente do carrossel:
 * - rotação automática configurável (intervalMs);
 * - navegação manual (setas + indicadores);
 * - pausa em interação (mouse, foco e toque);
 * - teclado (setas esquerda/direita no contêiner + botões focáveis);
 * - movimento reduzido: sem rotação automática e sem transição;
 * - identificação publicitária vem do componente servidor (selo PUBLICIDADE);
 * - rastreamento: impressões registradas 1× por render no servidor e cliques
 *   pelo /ads/click/[token] existente — a rotação NÃO re-registra eventos.
 */
export function BannerSlideClient({
  slides,
  intervalMs = DEFAULT_SLIDE_INTERVAL_MS,
}: {
  slides: BannerSlideItem[];
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const auto = slideShouldAutoRotate({ reducedMotion, paused, count: slides.length });
  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(
      () => setIndex((i) => slideNextIndex(i, 1, slides.length)),
      intervalMs
    );
    return () => clearInterval(timer);
  }, [auto, intervalMs, slides.length]);

  const go = useCallback(
    (delta: number) => setIndex((i) => slideNextIndex(i, delta, slides.length)),
    [slides.length]
  );
  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  if (slides.length === 0) return null;

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Anúncios"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          go(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          go(1);
        }
      }}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      onTouchStart={pause}
      onTouchEnd={resume}
      className="group relative overflow-hidden rounded-xl border border-line bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div
        className="flex transition-transform duration-500 motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <div
            key={slide.key}
            className="w-full shrink-0 px-4 py-3"
            aria-hidden={i !== index}
            inert={i !== index || undefined}
          >
            {/* <a> proposital: Link do Next faria fetch RSC + navegação (2 GETs = 2 cliques)
                e o prefetch dispararia cliques falsos ao entrar no viewport (P-021.2). */}
            <a
              href={slide.href}
              tabIndex={i === index ? 0 : -1}
              className="flex h-[100px] items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-[90px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- criativo externo */}
              <img
                src={slide.image}
                alt={slide.alt}
                width={slide.width ?? undefined}
                height={slide.height ?? undefined}
                className={cn(
                  "mx-auto h-full w-auto max-w-full object-contain",
                  // PRT 017 FASE I — banner vertical 300x600 em dimensão
                  // nominal (proporção 1:2) quando a largura permitir;
                  // responsivo sem extrapolar a coluna.
                  slide.width === 300 && slide.height === 600 &&
                    "aspect-[1/2] w-full max-w-[300px] h-auto"
                )}
              />
            </a>
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Anúncio anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-line bg-background/90 p-1.5 text-ink opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Próximo anúncio"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-line bg-background/90 p-1.5 text-ink opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <div className="flex justify-center gap-1.5 pb-2" role="group" aria-label="Selecionar anúncio">
            {slides.map((slide, i) => (
              <button
                key={slide.key}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Ir para anúncio ${i + 1} de ${slides.length}`}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "size-2 rounded-full transition-colors",
                  i === index ? "bg-primary" : "bg-line hover:bg-ink-soft"
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { NewsImage } from "@/components/news/news-image";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { DataStatus, HeroArticle } from "@/lib/types/content";
import { cn } from "@/lib/utils";

export interface ManchetePrincipalProps {
  items: HeroArticle[];
  status: DataStatus;
  message?: string;
}

const AUTO_ADVANCE_MS = 8000;

/**
 * Manchete principal — imagem grande, gradiente, chapéu + cidade,
 * título editorial grande e navegação de carrossel quando há mais de uma.
 */
export function ManchetePrincipal({ items, status, message }: ManchetePrincipalProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const count = items.length;
  const multiple = count > 1;

  useEffect(() => {
    if (!multiple || paused) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;
    timerRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, AUTO_ADVANCE_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [multiple, paused, count]);

  if (status !== "ok" || count === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface/60 p-6">
        <Skeleton className="aspect-[16/9] w-full rounded-lg md:aspect-[2/1]" />
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        {message && (
          <p className="mt-4 text-xs text-ink-faint">
            {message} — manchete conectada à API editorial na Fase 3.
          </p>
        )}
      </div>
    );
  }

  const article = items[index];

  const goTo = (next: number) => {
    setIndex((next + count) % count);
  };

  return (
    <section
      aria-label="Manchete principal"
      aria-roledescription="carrossel"
      className="group relative overflow-hidden rounded-xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative">
        <NewsImage
          src={article.image?.url}
          alt={article.image?.alt ?? ""}
          priority
          className="aspect-[16/9] md:aspect-[2/1] lg:aspect-[16/8]"
          sizes="(max-width: 1024px) 100vw, 66vw"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/10"
          aria-hidden
        />
        <div className="absolute inset-x-0 bottom-0 p-4 md:p-8">
          <div className="flex flex-wrap gap-1.5">
            {article.chapeu && (
              <Badge variant="category" size="sm">{article.chapeu}</Badge>
            )}
            {article.city && (
              <Badge variant="overlay" size="sm">{article.city.name}</Badge>
            )}
          </div>
          <h1 className="mt-2 max-w-3xl font-editorial text-2xl font-bold leading-tight text-white md:text-4xl">
            <Link
              href={`/noticia/${article.slug}`}
              className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {article.title}
            </Link>
          </h1>
          {article.subtitle && (
            <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-white/85 md:text-base">
              {article.subtitle}
            </p>
          )}
        </div>
      </div>

      {multiple && (
        <>
          <div className="absolute left-3 top-1/2 -translate-y-1/2 md:left-4">
            <button
              type="button"
              aria-label="Manchete anterior"
              onClick={() => goTo(index - 1)}
              className="flex size-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-11"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 md:right-4">
            <button
              type="button"
              aria-label="Próxima manchete"
              onClick={() => goTo(index + 1)}
              className="flex size-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-11"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <div className="absolute right-4 top-4 flex gap-1.5" aria-hidden>
            {items.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "size-1.5 rounded-full",
                  i === index ? "bg-primary" : "bg-white/60"
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

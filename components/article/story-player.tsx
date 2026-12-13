"use client";

/**
 * PLAYER DE WEB STORY (seções 2/8/12) — navegação por toque/setas,
 * progresso, texto sobre gradiente, CTA real para a matéria.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { trackArticleEvent } from "@/lib/analytics/article-events";

export interface StorySlideData {
  id: string;
  imageUrl: string | null;
  text: string;
  linkUrl: string | null;
}

export interface StoryPlayerProps {
  slides: StorySlideData[];
  title: string;
  articleUrl: string;
  articleId: string;
}

export function StoryPlayer({ slides, title, articleUrl, articleId }: StoryPlayerProps) {
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(false);
  const touchStart = useRef<number | null>(null);

  const total = slides.length;

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= total - 1) {
        trackArticleEvent("webstory_complete");
        return i;
      }
      return i + 1;
    });
  }, [total]);

  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    // Guarda PRT 021.1 (§7): story sem telas não dispara visualização
    if (total > 0) trackArticleEvent("webstory_view");
  }, [total]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
      if (event.key === "Escape") setClosed(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // Guarda PRT 021.1 (§7): story publicada sem slides NÃO pode quebrar a
  // página (slides[-1] é undefined → TypeError em current.imageUrl).
  if (total === 0) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-surface p-6 text-center">
        <p className="max-w-sm text-ink-soft">
          Esta Web Story ainda não tem telas.{" "}
          <Link href={articleUrl} className="font-bold text-ink underline hover:text-cnc-red">
            Leia a notícia completa
          </Link>
        </p>
      </div>
    );
  }

  const current = slides[Math.min(index, total - 1)];

  if (closed) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-surface p-6 text-center">
        <p className="max-w-sm text-ink-soft">
          Web Story encerrada.{" "}
          <Link href={articleUrl} className="font-bold text-ink underline hover:text-cnc-red">
            Leia a notícia completa
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative mx-auto h-[85vh] max-w-md overflow-hidden rounded-2xl bg-black shadow-2xl"
      role="region"
      aria-label={`Web Story: ${title}`}
    >
      {current.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagem editorial real
        <img
          src={current.imageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-navy via-navy-soft to-black" />
      )}

      {/* Gradiente de legibilidade (seção 8) */}
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />

      {/* Marca */}
      <div className="absolute left-4 top-4 flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/icon/icone-fundo-preto.png"
          alt=""
          className="size-8 rounded-md"
        />
        <span className="text-[11px] font-bold uppercase tracking-wide text-white/90">
          Conexão na Cidade
        </span>
      </div>

      {/* Texto do slide */}
      <div className="absolute inset-x-0 bottom-16 px-5 pb-2">
        <p
          className="font-editorial text-2xl font-bold leading-snug text-white drop-shadow-lg"
          style={{ textShadow: "0 2px 8px rgb(0 0 0 / 0.7)" }}
        >
          {current.text}
        </p>
        {current.linkUrl && (
          <Link
            href={current.linkUrl}
            onClick={() => trackArticleEvent("webstory_click_article")}
            className="mt-4 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Leia a notícia completa →
          </Link>
        )}
      </div>

      {/* Progresso */}
      <div className="absolute inset-x-0 top-0 z-10 flex gap-1 p-2" aria-hidden>
        {slides.map((slide, i) => (
          <div key={slide.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
            <div
              className={i <= index ? "h-full w-full bg-primary" : "h-full w-0"}
              style={i === index ? { width: `${((index + 0.5) / total) * 100}%` } : undefined}
            />
          </div>
        ))}
      </div>

      {/* Controles */}
      <button
        type="button"
        onClick={prev}
        aria-label="Tela anterior"
        className="absolute left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={next}
        aria-label="Próxima tela"
        className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white"
      >
        <ChevronRight className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => setClosed(true)}
        aria-label="Fechar Web Story"
        className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="size-4" aria-hidden />
      </button>

      {/* Toque para avançar (áreas laterais) */}
      <button
        type="button"
        aria-label="Avançar"
        onClick={next}
        onTouchStart={(e) => {
          touchStart.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const end = e.changedTouches[0]?.clientX ?? null;
          if (touchStart.current !== null && end !== null) {
            const delta = touchStart.current - end;
            if (delta > 40) next();
            else if (delta < -40) prev();
          }
          touchStart.current = null;
        }}
        className="absolute inset-0 z-0 cursor-pointer"
      />
    </div>
  );
}

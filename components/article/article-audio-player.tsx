"use client";

/**
 * VERSÃO EM ÁUDIO DA NOTÍCIA (seção 18) — Web Speech API (pt-BR).
 * Narra TÍTULO + SUBTÍTULO + CORPO (nunca menus/publicidade/HTML).
 * Play/pause/continuar, progresso, velocidade 1x–2x e posição lembrada.
 * Fallback sustentável do navegador; TTS de servidor pode substituir
 * futuramente sem mudar a interface (seção 19).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, Gauge } from "lucide-react";
import { trackArticleEvent } from "@/lib/analytics/article-events";
import { cn } from "@/lib/utils";

export interface ArticleAudioPlayerProps {
  slug: string;
  /** Texto plano pronto para narrar (título + subtítulo + corpo). */
  plainText: string;
}

const SPEEDS = [1, 1.25, 1.5, 2] as const;

function stripForSpeech(html: string): string {
  // Remove tags e entidades comuns; preserva pontuação para pausas naturais.
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#8211;/g, "–")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function ArticleAudioPlayer({ slug, plainText }: ArticleAudioPlayerProps) {
  // Hidratação estável: capacidade verificada APÓS o mount (effect).
  const [unsupported, setUnsupported] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [progress, setProgress] = useState(0); // 0..1
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const textRef = useRef(stripForSpeech(plainText));
  const positionRef = useRef(0);
  const finishedRef = useRef(false);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    // Lembra a posição por notícia (seção 18)
    try {
      const saved = Number(localStorage.getItem(`cnc-audio-pos:${slug}`) ?? 0);
      positionRef.current = Number.isFinite(saved) ? Math.min(Math.max(saved, 0), 0.98) : 0;
      setPosition(positionRef.current);
    } catch {
      /* storage indisponível */
    }
    return () => {
      stop();
    };
  }, [slug, stop]);

  // Persiste posição a cada 5% (para retomar depois)
  const persist = useCallback((ratio: number) => {
    try {
      localStorage.setItem(`cnc-audio-pos:${slug}`, String(ratio));
    } catch {
      /* storage indisponível */
    }
  }, [slug]);

  const speak = useCallback(
    (fromPosition: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      stop();

      const text = textRef.current;
      if (!text) return;
      const start = Math.floor(fromPosition * text.length);

      const utterance = new SpeechSynthesisUtterance(text.slice(start));
      utterance.lang = "pt-BR";
      utterance.rate = SPEEDS[speedIndex];
      utterance.onstart = () => {
        setPlaying(true);
        setLoading(false);
      };
      utterance.onend = () => {
        finishedRef.current = true;
        setPlaying(false);
        setProgress(1);
        positionRef.current = 0;
        persist(0);
        trackArticleEvent("article_audio_complete");
      };
      utterance.onerror = () => {
        setPlaying(false);
        setLoading(false);
      };
      // Progresso por limite de palavra (suportado no Chrome/Edge)
      utterance.onboundary = (event) => {
        if (event.name !== "word") return;
        const consumed = start + event.charIndex;
        const ratio = text.length ? consumed / text.length : 0;
        positionRef.current = ratio;
        setPosition(ratio);
        setProgress(ratio);
        persist(ratio);
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [persist, speedIndex, stop]
  );

  const toggle = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setUnsupported(true);
      return;
    }
    if (playing) {
      stop();
      return;
    }
    setLoading(true);
    trackArticleEvent("article_audio_play");
    const start = () => speak(positionRef.current);
    // Garante voz pt-BR carregada antes de narrar
    const voices = window.speechSynthesis.getVoices();
    if (voices.some((v) => v.lang.toLowerCase().startsWith("pt"))) {
      start();
      return;
    }
    // Alguns navegadores carregam vozes de forma assíncrona
    let started = false;
    const once = () => {
      if (!started) {
        started = true;
        start();
      }
    };
    window.speechSynthesis.addEventListener("voiceschanged", once, { once: true });
    setTimeout(() => {
      window.speechSynthesis.removeEventListener("voiceschanged", once);
      once();
    }, 1500);
  }, [playing, speak, stop]);

  const changeSpeed = useCallback(() => {
    const next = (speedIndex + 1) % SPEEDS.length;
    const wasPlaying = playing;
    const ratio = positionRef.current;
    stop();
    setSpeedIndex(next);
    if (wasPlaying) {
      setTimeout(() => speak(ratio), 80);
    }
  }, [playing, speak, speedIndex, stop]);

  if (unsupported) {
    return (
      <p className="flex items-center gap-2 text-xs text-ink-faint">
        <Volume2 className="size-4" aria-hidden />
        Áudio indisponível neste navegador.
      </p>
    );
  }

  return (
    <div
      className="article-audio flex w-full flex-col gap-2 rounded-lg border border-line bg-surface p-3"
      role="region"
      aria-label="Versão em áudio da notícia"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pausar áudio" : "Ouvir notícia"}
          title={playing ? "Pausar" : "Ouvir notícia"}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-black transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
        >
          {loading ? (
            <span className="size-3.5 animate-spin rounded-full border-2 border-black border-t-transparent" aria-hidden />
          ) : playing ? (
            <Pause className="size-4" aria-hidden />
          ) : (
            <Play className="size-4" aria-hidden />
          )}
        </button>

        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-strong"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-label="Progresso da narração"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <span className="shrink-0 text-[11px] font-bold tabular-nums text-ink-faint">
          {Math.round(progress * 100)}%
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-ink-soft">
        <span className="flex items-center gap-1">
          <Volume2 className="size-3.5" aria-hidden />
          {playing ? "Narrando…" : "Ouvir notícia"}
        </span>
        <button
          type="button"
          onClick={changeSpeed}
          className="flex items-center gap-1 rounded-md border border-line bg-background px-2 py-1 font-bold text-ink transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
          aria-label={`Velocidade da narração: ${SPEEDS[speedIndex]}x`}
          title="Velocidade"
        >
          <Gauge className="size-3.5" aria-hidden />
          {SPEEDS[speedIndex]}x
        </button>
      </div>
    </div>
  );
}

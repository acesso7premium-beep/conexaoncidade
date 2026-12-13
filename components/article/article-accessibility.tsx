"use client";

/**
 * BARRA DE ACESSIBILIDADE DA NOTÍCIA (seções 10-13)
 * A−/A+ (escala tipográfica, sem zoom do navegador) · Alto contraste ·
 * Modo leitura · Restaurar padrão. Preferências persistidas em localStorage
 * e reaplicadas em qualquer notícia.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Accessibility, Contrast, BookOpenText, RotateCcw, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { trackArticleEvent } from "@/lib/analytics/article-events";

const SCALE_STEPS = [0.9, 1, 1.1, 1.2, 1.3] as const;
const STORAGE_KEY = "cnc-article-prefs";

interface Prefs {
  scaleIndex: number; // 0..4 (90..130%)
  highContrast: boolean;
  readingMode: boolean;
}

const DEFAULT_PREFS: Prefs = { scaleIndex: 1, highContrast: false, readingMode: false };

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      scaleIndex:
        typeof parsed.scaleIndex === "number" && parsed.scaleIndex >= 0 && parsed.scaleIndex < SCALE_STEPS.length
          ? parsed.scaleIndex
          : 1,
      highContrast: Boolean(parsed.highContrast),
      readingMode: Boolean(parsed.readingMode),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* armazenamento indisponível */
  }
}

// Store externo (localStorage) lido via useSyncExternalStore — snapshot
// estável durante SSR/hidratação; preferências salvas são reaplicadas após
// a montagem sem setState síncrono em effect (evita re-render em cascata).
let prefsCache: Prefs = DEFAULT_PREFS;
const prefsListeners = new Set<() => void>();

function emitPrefs() {
  for (const listener of prefsListeners) listener();
}

function subscribePrefs(listener: () => void) {
  prefsListeners.add(listener);
  return () => {
    prefsListeners.delete(listener);
  };
}

function getPrefsSnapshot(): Prefs {
  return prefsCache;
}

function setPrefsStore(next: Prefs) {
  prefsCache = next;
  savePrefs(next);
  emitPrefs();
}

function updatePrefsStore(updater: (prev: Prefs) => Prefs) {
  setPrefsStore(updater(prefsCache));
}

export function ArticleAccessibility() {
  // getServerSnapshot: no SSR não há localStorage; servidor renderiza prefs padrão
  // (corrige "Missing getServerSnapshot" — PRT 009 ação 12).
  const prefs = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, () => DEFAULT_PREFS);

  // Reaplica preferências salvas ao montar (vale para qualquer notícia)
  useEffect(() => {
    const stored = loadPrefs();
    const current = getPrefsSnapshot();
    if (
      stored.scaleIndex !== current.scaleIndex ||
      stored.highContrast !== current.highContrast ||
      stored.readingMode !== current.readingMode
    ) {
      setPrefsStore(stored);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove(
      "cnc-fs-90", "cnc-fs-100", "cnc-fs-110", "cnc-fs-120", "cnc-fs-130",
      "cnc-hc", "cnc-reading"
    );
    const scaleClass = `cnc-fs-${Math.round(SCALE_STEPS[prefs.scaleIndex] * 100)}` as const;
    root.classList.add(scaleClass);
    if (prefs.highContrast) root.classList.add("cnc-hc");
    if (prefs.readingMode) root.classList.add("cnc-reading");
  }, [prefs]);

  const changeScale = useCallback((delta: 1 | -1) => {
    updatePrefsStore((prev) => {
      const next = Math.min(SCALE_STEPS.length - 1, Math.max(0, prev.scaleIndex + delta));
      if (delta === 1) trackArticleEvent("article_font_increase");
      else trackArticleEvent("article_font_decrease");
      return { ...prev, scaleIndex: next };
    });
  }, []);

  const toggleContrast = useCallback(() => {
    updatePrefsStore((prev) => {
      trackArticleEvent(prev.highContrast ? "article_contrast_off" : "article_contrast_on");
      return { ...prev, highContrast: !prev.highContrast };
    });
  }, []);

  const toggleReading = useCallback(() => {
    updatePrefsStore((prev) => {
      trackArticleEvent("article_reading_mode");
      return { ...prev, readingMode: !prev.readingMode };
    });
  }, []);

  const reset = useCallback(() => {
    setPrefsStore(DEFAULT_PREFS);
  }, []);

  const buttonBase =
    "flex items-center gap-1 rounded-md border border-line bg-background px-2.5 py-1.5 text-xs font-bold text-ink transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red";

  return (
    <div
      className="article-accessibility flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label="Acessibilidade da notícia"
    >
      <span className="flex items-center gap-1 text-xs font-semibold text-ink-faint">
        <Accessibility className="size-4" aria-hidden />
        Acessibilidade
      </span>
      <button type="button" className={buttonBase} onClick={() => changeScale(-1)} aria-label="Diminuir letra (A-)" title="Letra menor">
        <Minus className="size-3.5" aria-hidden /> A−
      </button>
      <button type="button" className={buttonBase} onClick={() => changeScale(1)} aria-label="Aumentar letra (A+)" title="Letra maior">
        <Plus className="size-3.5" aria-hidden /> A+
      </button>
      <button
        type="button"
        className={cn(buttonBase, prefs.highContrast && "bg-navy text-white border-navy")}
        onClick={toggleContrast}
        aria-pressed={prefs.highContrast}
        title="Alto contraste"
      >
        <Contrast className="size-3.5" aria-hidden /> Contraste
      </button>
      <button
        type="button"
        className={cn(buttonBase, prefs.readingMode && "bg-primary text-black border-primary")}
        onClick={toggleReading}
        aria-pressed={prefs.readingMode}
        title="Modo leitura"
      >
        <BookOpenText className="size-3.5" aria-hidden /> Modo leitura
      </button>
      <button type="button" className={buttonBase} onClick={reset} title="Restaurar padrão">
        <RotateCcw className="size-3.5" aria-hidden /> Restaurar
      </button>
    </div>
  );
}

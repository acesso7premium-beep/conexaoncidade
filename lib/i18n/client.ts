"use client";

/** I18N — camada CLIENTE: preferência persistida (localStorage),
 * estado sincronizado entre componentes via evento custom e
 * <html lang> atualizado. Nenhuma dependência extra. */

import { useCallback, useEffect, useState } from "react";
import { DICTIONARIES, DEFAULT_LANG, LANG_COOKIE, type Lang } from "@/lib/i18n/dictionaries";

const STORAGE_KEY = "cnc_lang";

function readInitial(): Lang {
  if (typeof window === "undefined") return DEFAULT_LANG;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") return saved;
  } catch {
    /* armazenamento indisponível */
  }
  return DEFAULT_LANG;
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* sem armazenamento — aplica só nesta sessão */
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent("cnc-lang", { detail: lang }));
}

export function useLang(): { lang: Lang; setLang: (l: Lang) => void; t: (key: string) => string } {
  const [lang, setState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    const apply = (l: Lang) => {
      setState(l);
      document.documentElement.lang = l;
    };
    apply(readInitial());
    const onEvent = (e: Event) => apply((e as CustomEvent<Lang>).detail);
    window.addEventListener("cnc-lang", onEvent);
    return () => window.removeEventListener("cnc-lang", onEvent);
  }, []);

  const choose = useCallback((l: Lang) => {
    setState(l);
    setLang(l);
  }, []);

  const t = useCallback(
    (key: string) => DICTIONARIES[lang][key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key,
    [lang]
  );

  return { lang, setLang: choose, t };
}

/** Links de versão do artigo (página de notícia) — o seletor global
 * do cabeçalho vira o navegador de versões quando presentes. */
export interface ArticleLangLinks {
  ptUrl?: string;
  enUrl?: string | null;
  esUrl?: string | null;
  currentLang?: Lang;
}

let _articleLinks: ArticleLangLinks | null = null;
const _listeners = new Set<() => void>();

export function setArticleLangLinks(links: ArticleLangLinks | null): void {
  _articleLinks = links;
  _listeners.forEach((l) => l());
}

export function getArticleLangLinks(): ArticleLangLinks | null {
  return _articleLinks;
}

export function useArticleLangLinks(): ArticleLangLinks | null {
  const [links, setLinks] = useState<ArticleLangLinks | null>(null);
  useEffect(() => {
    const update = () => setLinks(_articleLinks);
    update();
    _listeners.add(update);
    return () => {
      _listeners.delete(update);
    };
  }, []);
  return links;
}

"use client";

/** Ponte: publica os links de versão do artigo para o seletor global
 * do cabeçalho (evita controles POR|ING|ESP duplicados na notícia). */
import { useEffect } from "react";
import { setArticleLangLinks, type ArticleLangLinks } from "@/lib/i18n/client";

export function ArticleLangBridge({ links }: { links: ArticleLangLinks }) {
  useEffect(() => {
    setArticleLangLinks(links);
    return () => setArticleLangLinks(null);
  }, [links]);
  return null;
}

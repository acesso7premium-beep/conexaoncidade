"use client";

import { useSyncExternalStore } from "react";
import { Bookmark } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";

export interface BookmarkButtonProps {
  articleId: string;
  articleSlug: string;
  className?: string;
}

const STORAGE_KEY = "conexao:bookmarks";
const CHANGE_EVENT = "conexao:bookmarks-changed";

const EMPTY: string[] = [];

function readBookmarks(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Salvar notícia — para visitantes, guarda no dispositivo (localStorage).
 * Com o Conexão ID (Fase 10), o salvamento será sincronizado com o servidor.
 */
export function BookmarkButton({ articleId, articleSlug, className }: BookmarkButtonProps) {
  const bookmarks = useSyncExternalStore(subscribe, readBookmarks, () => EMPTY);
  const saved = bookmarks.includes(articleId);

  const toggle = () => {
    const list = readBookmarks();
    const updated = saved
      ? list.filter((id) => id !== articleId)
      : [...new Set([...list, articleId])];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch {
      // Sem persistência disponível (modo privado).
    }
    // Conexão ID (Fase 10): artigoSlug será usado na sincronização com o servidor.
    void articleSlug;
  };

  return (
    <IconButton
      aria-label={saved ? "Remover das notícias salvas" : "Salvar notícia"}
      aria-pressed={saved}
      onClick={toggle}
      className={className}
    >
      <Bookmark
        className={cn("size-4.5", saved && "fill-primary text-primary")}
        aria-hidden
      />
    </IconButton>
  );
}

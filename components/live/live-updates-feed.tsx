"use client";

import { useEffect, useRef, useState } from "react";
import { LiveCard } from "@/components/news/live-card";
import type { LiveUpdate } from "@/lib/types/content";

const POLL_INTERVAL_MS = 60_000;

export interface LiveUpdatesFeedProps {
  initialItems: LiveUpdate[];
}

/**
 * Feed do Conexão Agora — dados iniciais do servidor (SSR) com atualização
 * incremental por polling (60s), sem recarregar a página. Falha silenciosa:
 * se a API cair, o último estado continua exibido.
 */
export function LiveUpdatesFeed({ initialItems }: LiveUpdatesFeedProps) {
  const [items, setItems] = useState(initialItems);
  const [updating, setUpdating] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const poll = async () => {
      try {
        setUpdating(true);
        const response = await fetch("/api/v1/live-updates?limit=50", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { items?: LiveUpdate[] };
        if (mounted.current && data.items) setItems(data.items);
      } catch {
        // Falha isolada — mantém o último estado (seção 64).
      } finally {
        if (mounted.current) setUpdating(false);
      }
    };
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div>
      <p className="sr-only" role="status" aria-live="polite">
        {updating ? "Atualizando o feed ao vivo…" : ""}
      </p>
      <ol className="divide-y divide-line">
        {items.map((update) => (
          <li key={update.id} className="list-none">
            <LiveCard update={update} />
          </li>
        ))}
      </ol>
    </div>
  );
}

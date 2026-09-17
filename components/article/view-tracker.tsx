"use client";

import { useEffect, useRef } from "react";

/**
 * Rastreio de visualização — registra UMA leitura por sessão/matéria.
 * Chave anônima no localStorage (sem dados pessoais — LGPD); o servidor
 * também deduplica refresh repetitivo em 30 minutos (seção 11).
 */
export function ViewTracker({ articleId }: { articleId: string }) {
  const reported = useRef(false);

  useEffect(() => {
    if (reported.current) return;
    // Não repete dentro da mesma sessão de navegação
    if (sessionStorage.getItem(`view:${articleId}`)) return;
    reported.current = true;
    sessionStorage.setItem(`view:${articleId}`, "1");

    let sessionKey = "";
    try {
      sessionKey = localStorage.getItem("conexao:visitor") ?? "";
      if (!sessionKey) {
        sessionKey = `v-${crypto.randomUUID()}`;
        localStorage.setItem("conexao:visitor", sessionKey);
      }
    } catch {
      sessionKey = `s-${articleId}`;
    }

    fetch("/api/v1/analytics/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId,
        sessionKey,
        device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 50) : null,
      }),
      keepalive: true,
    }).catch(() => {
      // Analytics falha isoladamente — a matéria continua (seção 64).
    });
  }, [articleId]);

  return null;
}

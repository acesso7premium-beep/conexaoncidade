/**
 * Rastreamento de eventos de navegação (Fase 7) — sem dados pessoais.
 *
 * Envia para POST /api/v1/analytics/event (allowlist + rate-limit por IP
 * no servidor). Falha silenciosa: analytics nunca pode derrubar a UI.
 * Regra de privacidade: nunca enviar termos de busca, nomes ou URLs com
 * dados pessoais — apenas tipos de evento, ids internos e contexto.
 */
export interface TrackPayload {
  articleId?: string;
  payload?: Record<string, string | number | boolean>;
}

export function trackEvent(eventType: string, data?: TrackPayload): void {
  if (typeof window === "undefined") return;
  fetch("/api/v1/analytics/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: eventType,
      article_id: data?.articleId,
      payload: data?.payload,
    }),
    keepalive: true,
  }).catch(() => {
    // analytics não pode quebrar a navegação
  });
}

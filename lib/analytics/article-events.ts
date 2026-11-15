"use client";

/**
 * EVENTOS DE ANALYTICS DO ARTIGO (seção 60) — envio leve, sem PII.
 * article_view é registrado no servidor; interações (áudio, fonte,
 * compartilhamento, modo leitura, idioma) chegam aqui por POST.
 */
export type ArticleEventName =
  | "article_audio_play"
  | "article_audio_complete"
  | "article_share"
  | "article_copy_link"
  | "article_font_increase"
  | "article_font_decrease"
  | "article_contrast_on"
  | "article_contrast_off"
  | "article_reading_mode"
  | "article_language_change"
  | "related_article_click"
  | "webstory_view"
  | "webstory_complete"
  | "webstory_click_article";

export function trackArticleEvent(
  event: ArticleEventName,
  payload?: Record<string, string>
): void {
  try {
    const body = JSON.stringify({
      event_type: event,
      article_id: window.__CNC_ARTICLE_ID__ ?? null,
      payload,
    });
    // fire-and-forget com keepalive (não atrasa a navegação)
    void fetch("/api/v1/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    /* analytics nunca pode quebrar a página */
  }
}

declare global {
  interface Window {
    __CNC_ARTICLE_ID__?: string;
  }
}

/**
 * Formatação de datas/horários em pt-BR.
 * Todas as funções fixam o fuso America/Sao_Paulo para consistência
 * entre servidor (UTC) e navegador.
 */

export const TIME_ZONE = "America/Sao_Paulo";

/** "16 de setembro de 2026" */
/**
 * TEMPO DE LEITURA (seção 9) — média de leitura em pt-BR: 200 palavras/min.
 * Exclui HTML/menus/publicidade por construção (recebe apenas o texto
 * editorial). Mínimo de 1 minuto; calculado em runtime, nunca gravado.
 */
export function readingTimeMinutes(contentHtml: string): number {
  const plain = contentHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = plain ? plain.split(" ").length : 0;
  return Math.max(1, Math.round(words / 200));
}

/**
 * TEXTO PARA NARRAÇÃO (seção 18) — remove HTML/entidades preservando
 * a pontuação (pausas naturais). Nunca narra menus, publicidade ou
 * elementos técnicos: recebe apenas título + subtítulo + corpo.
 */
export function stripHtmlForSpeech(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatDatePtBR(input: string | Date): string {
  const date = toDate(input);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "Quarta-feira, 16 de setembro de 2026" (topo do portal) */
export function formatLongDatePtBR(input: string | Date): string {
  const date = toDate(input);
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return capitalize(formatted);
}

/** "14:32" */
export function formatTimePtBR(input: string | Date): string {
  const date = toDate(input);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** "16/09/2026 às 14:32" */
export function formatDateTimePtBR(input: string | Date): string {
  const date = toDate(input);
  const datePart = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  return `${datePart} às ${formatTimePtBR(date)}`;
}

/** "1.234.567" */
export function formatNumberPtBR(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value);
}

/** "há 2 horas" — usado apenas em client components (evita mismatch de hidratação). */
export function timeAgoPtBR(input: string | Date, now: Date = new Date()): string {
  const date = toDate(input);
  const diffMin = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 30) return `há ${diffD} ${diffD === 1 ? "dia" : "dias"}`;
  return formatDatePtBR(date);
}

function toDate(input: string | Date): Date {
  return input instanceof Date ? input : new Date(input);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

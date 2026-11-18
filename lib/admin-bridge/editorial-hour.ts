/**
 * HORA EDITORIAL — PRT 024 FASE D (regra do operador, missão FASE C).
 *
 * Contrato exato: horário editorial = data original da fonte + 12 minutos.
 * É um valor CALCULADO para exibição/ordenamento editorial — distinto do
 * horário real de publicação (`publishedAt`) e do horário de inserção no
 * portal (`createdAt`).
 *
 * Regras (não negociáveis):
 * - Sem retroatividade: nunca altera a data original persistida.
 * - Nunca inventar horário: sem data original → `null` (o consumidor exibe
 *   estado honesto, nunca um valor fabricado).
 * - Nunca alterar `publishedAt` nem qualquer coluna do banco: função pura.
 */

export const EDITORIAL_HOUR_OFFSET_MINUTES = 12;

export function editorialHour(
  originalPublishedAt: string | Date | null | undefined
): Date | null {
  if (originalPublishedAt === null || originalPublishedAt === undefined) return null;
  const base =
    originalPublishedAt instanceof Date
      ? originalPublishedAt
      : new Date(originalPublishedAt);
  if (Number.isNaN(base.getTime())) return null;
  return new Date(base.getTime() + EDITORIAL_HOUR_OFFSET_MINUTES * 60_000);
}

/** ISO string da hora editorial (ou null quando a data original é ausente/inválida). */
export function editorialHourIso(
  originalPublishedAt: string | Date | null | undefined
): string | null {
  const d = editorialHour(originalPublishedAt);
  return d ? d.toISOString() : null;
}

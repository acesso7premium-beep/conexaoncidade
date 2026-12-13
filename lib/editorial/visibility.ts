/**
 * PRT 009 — VISIBILIDADE EDITORIAL (FASE C).
 *
 * Situação editorial, classificação histórica e visibilidade pública são
 * SEPARADAS:
 * - Situação editorial = `articles.status` (workflow).
 * - Classificação histórica = DERIVADA da data original (publicado há
 *   muito tempo) — rótulo transparente, nunca falsifica a data.
 * - Visibilidade pública = status veiculável + janela de exibição.
 *
 * Regras (missão PRT 009):
 * - Nenhuma publicação legítima fica permanentemente impedida de ser
 *   exibida por causa de datas anteriores, encerramento ou arquivamento —
 *   republicar/restaurar são atos manuais do Super Admin, sem restrição
 *   temporal.
 * - published_at (data original) NUNCA é sobrescrita por republicação.
 * - publicada/atualizada NUNCA somem automaticamente por data (a janela
 *   de exibição só se aplica a republicada/restaurada; retirar de
 *   circulação é ato manual — pausar/arquivar/encerrar).
 */

import { sql, type SQL } from "drizzle-orm";
import { articles } from "@/lib/db/schema/editorial";

/** Status visíveis publicamente (PRT 009 — republicada/restaurada incluídos). */
export const PUBLISHED_STATUSES = [
  "publicada",
  "atualizada",
  "republicada",
  "restaurada",
] as const;

export type PublicArticleStatus = (typeof PUBLISHED_STATUSES)[number];

/** Status que NUNCA são exibidos publicamente (sem ato manual de reexposição). */
export const NON_PUBLIC_STATUSES = [
  "rascunho",
  "em_apuracao",
  "em_redacao",
  "em_revisao",
  "aprovada",
  "agendada",
  "pausada",
  "encerrada",
  "arquivada",
] as const;

/**
 * CLASSIFICAÇÃO HISTÓRICA derivada (FASE C.1/C.2) — conteúdo cuja data
 * original de publicação é anterior ao limiar é exibido como histórico,
 * SEM alterar a data. Nunca falsifica datas nem autoria.
 */
export const HISTORIC_THRESHOLD_MS = 365 * 24 * 60 * 60 * 1000; // 1 ano

export function isHistoricallyClassified(
  publishedAt: Date | null,
  now: Date = new Date()
): boolean {
  if (!publishedAt) return false;
  return now.getTime() - publishedAt.getTime() >= HISTORIC_THRESHOLD_MS;
}

/**
 * JANELA DE EXIBIÇÃO de conteúdo (função pura, testável):
 * - Sem janela (displayStartsAt NULL): visível (regra geral — datas não
 *   escondem conteúdo).
 * - Com janela: visível somente dentro de [displayStartsAt, displayEndsAt]
 *   (displayEndsAt NULL = sem prazo).
 * Aplica-se a republicada/restaurada; publicada/atualizada ignoram a janela.
 */
export function isDisplayWindowOpen(
  displayStartsAt: Date | null,
  displayEndsAt: Date | null,
  now: Date = new Date()
): boolean {
  if (!displayStartsAt) return true;
  if (displayStartsAt.getTime() > now.getTime()) return false;
  if (displayEndsAt && displayEndsAt.getTime() < now.getTime()) return false;
  return true;
}

/**
 * Fragmento SQL espelho da regra acima para consultas públicas:
 * republicada/restaurada respeitam a janela de exibição;
 * publicada/atualizada permanecem visíveis (datas não escondem).
 */
export function articleVisibilitySql(nowIso: string): SQL {
  return sql`(
    ${articles.status} IN ('publicada','atualizada')
    OR (
      ${articles.status} IN ('republicada','restaurada')
      AND (
        ${articles.displayStartsAt} IS NULL
        OR ${articles.displayStartsAt} <= ${nowIso}
      )
      AND (
        ${articles.displayEndsAt} IS NULL
        OR ${articles.displayEndsAt} >= ${nowIso}
      )
    )
  )`;
}

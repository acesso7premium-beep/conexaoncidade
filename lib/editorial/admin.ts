/**
 * PRT 009 — AUTONOMIA EDITORIAL (FASE C) — camada de serviço, funções puras.
 *
 * Regras da missão:
 * - Nenhuma validação temporal impede uma operação administrativa legítima:
 *   cadastrar com data anterior, republicar notícias antigas, restaurar
 *   arquivadas, programar republicação, manter visível sem prazo, retirar de
 *   circulação sem excluir.
 * - published_at (data original da publicação) NUNCA é sobrescrita
 *   automaticamente — republicação grava republished_at e abre a janela de
 *   exibição; a data original permanece como histórico transparente.
 * - Restrições jurídicas, direitos autorais, LGPD, moderação, autorização
 *   territorial e segurança permanecem preservadas (guardas existentes).
 */

import { articles } from "@/lib/db/schema/editorial";

export type ArticleRow = typeof articles.$inferSelect;
export type ArticleStatus = ArticleRow["status"];

export type EditorialAction =
  | "republicar"
  | "restaurar"
  | "pausar"
  | "arquivar"
  | "encerrar"
  | "fixar_home"
  | "remover_destaque";

/** Status resultante de cada ação (sem restrição temporal). */
export const STATUS_BY_ACTION: Record<
  "republicar" | "restaurar" | "pausar" | "arquivar" | "encerrar",
  ArticleStatus
> = {
  republicar: "republicada",
  restaurar: "restaurada",
  pausar: "pausada",
  arquivar: "arquivada",
  encerrar: "encerrada",
};

export interface RepublicationFields {
  status: "republicada";
  republishedAt: Date;
  /** Janela aberta desde agora, sem prazo (Super Admin encerra quando quiser). */
  displayStartsAt: Date;
  displayEndsAt: null;
}

/**
 * REPUBLICAR — conteúdo volta a circular com janela de exibição aberta
 * desde agora e sem prazo. published_at permanece INTOCADO.
 */
export function computeRepublicationFields(now: Date = new Date()): RepublicationFields {
  return {
    status: "republicada",
    republishedAt: now,
    displayStartsAt: now,
    displayEndsAt: null,
  };
}

export interface RestorationFields {
  status: "restaurada";
  restoredAt: Date;
  republishedAt: Date;
  displayStartsAt: Date;
  displayEndsAt: null;
}

/** RESTAURAR — conteúdo arquivado/encerrado volta à circulação (sem prazo). */
export function computeRestorationFields(now: Date = new Date()): RestorationFields {
  return {
    status: "restaurada",
    restoredAt: now,
    republishedAt: now,
    displayStartsAt: now,
    displayEndsAt: null,
  };
}

export type EditorialPatchInput = {
  title?: string;
  chapeu?: string | null;
  subtitle?: string | null;
  status?: ArticleStatus;
  /** Data original da publicação — alteração explícita e auditada, nunca automática. */
  publishedAt?: Date | null;
  republishedAt?: Date | null;
  displayStartsAt?: Date | null;
  displayEndsAt?: Date | null;
  archivedAt?: Date | null;
  restoredAt?: Date | null;
  categoryId?: string | null;
  cityId?: string | null;
  destaque?: ArticleRow["destaque"];
  imageHero?: string | null;
  summaryPoints?: string[] | null;
  seoMetaTitle?: string | null;
  seoMetaDescription?: string | null;
};

/** CAMPOS EDITÁVEIS EM LOTE (operações em lote — FASE K.1). */
export type EditorialBatchInput = {
  status?: ArticleStatus;
  republishedAt?: Date | null;
  displayStartsAt?: Date | null;
  displayEndsAt?: Date | null;
  archivedAt?: Date | null;
  restoredAt?: Date | null;
  categoryId?: string | null;
  cityId?: string | null;
  destaque?: ArticleRow["destaque"];
};

/** Ações válidas para lote (idempotentes por id). */
export const BATCH_ACTIONS: ReadonlySet<EditorialAction> = new Set([
  "republicar",
  "restaurar",
  "pausar",
  "arquivar",
  "encerrar",
  "fixar_home",
  "remover_destaque",
]);

export function computeBatchFields(
  action: EditorialAction,
  now: Date = new Date()
): EditorialBatchInput {
  switch (action) {
    case "republicar":
      return computeRepublicationFields(now);
    case "restaurar":
      return computeRestorationFields(now);
    case "pausar":
      return { status: "pausada" };
    case "arquivar":
      return { status: "arquivada", archivedAt: now };
    case "encerrar":
      return { status: "encerrada", archivedAt: now };
    case "fixar_home":
      return { destaque: "home" };
    case "remover_destaque":
      return { destaque: "none" };
  }
}

/** Status que participam do fluxo editorial do acervo (todos, sem exceção). */
export const ACERVO_STATUSES: ArticleStatus[] = [
  "publicada",
  "atualizada",
  "republicada",
  "restaurada",
  "agendada",
  "aprovada",
  "em_revisao",
  "em_redacao",
  "em_apuracao",
  "rascunho",
  "pausada",
  "encerrada",
  "arquivada",
];

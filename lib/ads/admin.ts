/**
 * PRT 007 — AUTONOMIA DO SUPER ADMIN (camada de serviço, funções puras).
 *
 * Regras da missão (itens 03/07):
 * - Nenhuma regra temporal, status de arquivamento ou exigência de vigência
 *   atual impede o Super Admin: registrar campanhas com datas passadas,
 *   restaurar encerradas/arquivadas, republicar vencidas, agendar, duplicar,
 *   pausar/reativar manualmente, campanhas sem prazo.
 * - A expiração NUNCA apaga arquivos nem impede reativação manual; apenas
 *   tira a campanha da veiculação AUTOMÁTICA (motor).
 * - Autenticação, permissões (guardAdminApi/canManageTaxonomy), isolamento
 *   multi-tenant e auditoria permanecem intactos — esta camada NÃO altera
 *   guardas; ela só define o que cada ação administrativa faz com os dados.
 */

import { adCampaigns } from "@/lib/db/schema/business";

/** Linha completa de ad_campaigns (inferida do schema). */
export type AdCampaignRow = typeof adCampaigns.$inferSelect;

/** Status possíveis de uma campanha. */
export type CampaignStatus = AdCampaignRow["status"];

export type CampaignAdminAction =
  | "pausar"
  | "ativar"
  | "restaurar"
  | "arquivar"
  | "encerrar"
  | "cancelar";

/** Status resultante de cada ação manual (nenhuma restrição temporal). */
export const STATUS_BY_ACTION: Record<CampaignAdminAction, CampaignStatus> = {
  pausar: "pausada",
  ativar: "ativa",
  restaurar: "restaurada",
  arquivar: "arquivada",
  encerrar: "encerrada",
  cancelar: "cancelada",
};

export interface RestoreFields {
  status: "restaurada";
  isActive: boolean;
  displayStartsAt: Date;
  /** NULL = exibição por prazo indeterminado (Super Admin encerra quando quiser). */
  displayEndsAt: null;
  republishedAt: Date;
}

/**
 * RESTAURAR/REPUBLICAR — volta a veicular com a janela de exibição aberta
 * a partir de agora e sem prazo. A vigência ORIGINAL (startsAt/endsAt)
 * permanece intocada no banco (missão item 04).
 */
export function computeRestoreFields(now: Date = new Date()): RestoreFields {
  return {
    status: "restaurada",
    isActive: true,
    displayStartsAt: now,
    displayEndsAt: null,
    republishedAt: now,
  };
}

export interface ActivateFields {
  status: "ativa";
  isActive: boolean;
}

/** ATIVAR manualmente — sem mudar janelas; o Super Admin ajusta datas à parte. */
export function computeActivateFields(): ActivateFields {
  return { status: "ativa", isActive: true };
}

/**
 * AGENDAR — janela de exibição futura com status agendada; o motor passa a
 * veicular automaticamente quando a janela começar (sem escrita automática
 * no banco — startOk do motor faz o trabalho).
 */
export function computeScheduleFields(
  displayStartsAt: Date,
  displayEndsAt: Date | null
): { status: "agendada"; isActive: boolean; displayStartsAt: Date; displayEndsAt: Date | null } {
  return { status: "agendada", isActive: true, displayStartsAt, displayEndsAt };
}

/** Campos nulos significam "não informado" (não alterar). */
export type CampaignPatchInput = {
  name?: string;
  advertiserId?: string | null;
  productId?: string | null;
  model?: string;
  priority?: number;
  weight?: number;
  isExclusive?: boolean;
  urlTarget?: string | null;
  whatsapp?: string | null;
  utm?: string | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  displayStartsAt?: Date | null;
  displayEndsAt?: Date | null;
  republishedAt?: Date | null;
  status?: CampaignStatus;
  isActive?: boolean;
  /** PRT 009 B.3 — visibilidade na galeria pública /campanhas. */
  galleryVisible?: boolean;
  /** PRT 009 B.1 — fixação em posição (vence a rotação nos slots). */
  isPinned?: boolean;
};

/** Duplicação: novo nome padrão sem mutar o original. */
export function duplicatedCampaignName(name: string): string {
  return `${name} (cópia)`;
}

/** Valores de status que a biblioteca considera "anteriores" (vigência vencida). */
export const HISTORICAL_STATUSES: ReadonlySet<CampaignStatus> = new Set([
  "encerrada",
  "arquivada",
]);

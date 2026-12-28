/**
 * PRT 020 ADENDO DE CONTINUIDADE — D05/D06 (G3): FUNIL DE VENDAS e
 * RENOVAÇÃO INTERNA. Estágios parametrizáveis sobre a tabela leads
 * existente (nada duplicado); renovação = solicitação/rascunho interno
 * com dedup — NUNCA envio externo, débito ou renovação automática.
 */

export type LeadStage =
  | "lead"
  | "qualificacao"
  | "proposta"
  | "negociacao"
  | "aceite"
  | "ganho"
  | "perda";

export const LEAD_STAGE_TRANSITIONS: Record<LeadStage, LeadStage[]> = {
  lead: ["qualificacao", "perda"],
  qualificacao: ["proposta", "perda"],
  proposta: ["negociacao", "perda"],
  negociacao: ["aceite", "perda"],
  aceite: ["ganho", "perda"],
  ganho: [],
  perda: [],
};

export function canTransitionLead(from: LeadStage, to: LeadStage): boolean {
  return LEAD_STAGE_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Estágio inválido/incompleto cai no padrão 'lead' (nunca inventado). */
export function normalizeLeadStage(stage: string | null | undefined): LeadStage {
  return (LEAD_STAGE_TRANSITIONS as Record<string, LeadStage[]>)[stage ?? ""] ? (stage as LeadStage) : "lead";
}

export type RenewalStatus = "rascunho" | "cancelado" | "concluido";

export const RENEWAL_TRANSITIONS: Record<RenewalStatus, RenewalStatus[]> = {
  rascunho: ["cancelado", "concluido"],
  cancelado: [],
  concluido: [],
};

export function canTransitionRenewal(from: RenewalStatus, to: RenewalStatus): boolean {
  return RENEWAL_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Chave de dedup da renovação: campanha + período de referência. */
export function renewalDedupKey(campaignId: string, referenceMonth: string): string {
  return `renov:${campaignId}:${referenceMonth}`;
}

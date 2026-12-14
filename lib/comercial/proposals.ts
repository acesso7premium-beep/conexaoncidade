/**
 * PRT 020 C05 — JORNADA DE PROPOSTAS (orçamento → análise → proposta).
 * Estados e transições auditadas; expiração por validUntil; aceite
 * explícito vincula a versão (snapshot) — nunca uma cobrança.
 */

export type ProposalStatus =
  | "rascunho"
  | "solicitado"
  | "em_analise"
  | "enviado"
  | "aceito"
  | "recusado"
  | "expirado";

export const PROPOSAL_TRANSITIONS: Record<ProposalStatus, ProposalStatus[]> = {
  rascunho: ["solicitado"],
  solicitado: ["em_analise", "recusado", "expirado"],
  em_analise: ["enviado", "recusado"],
  enviado: ["aceito", "recusado", "expirado"],
  aceito: [],
  recusado: [],
  expirado: [],
};

export function canTransitionProposal(from: ProposalStatus, to: ProposalStatus): boolean {
  return PROPOSAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface ProposalRow {
  status: string;
  validUntil: Date | null;
}

/** Expiração automática por validade (relógio do servidor). */
export function proposalExpired(row: ProposalRow, now: Date): boolean {
  return row.validUntil !== null && row.validUntil.getTime() <= now.getTime();
}

/** Normaliza transições de formulário admin para o alvo canônico. */
export const PROPOSAL_ACTION_MAP: Record<string, ProposalStatus> = {
  em_analise: "em_analise",
  enviar: "enviado",
  aceitar: "aceito",
  recusar: "recusado",
  expirar: "expirado",
};

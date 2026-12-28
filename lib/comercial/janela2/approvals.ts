/**
 * PRT 020 ADENDO 004 — EXECUÇÃO SUPERVISIONADA.
 * Política humana vigente: NADA automático. Aprovação é CONDIÇÃO
 * TÉCNICA de execução, não texto decorativo: status, hash do artefato,
 * escopo, ambiente, validade e revogação são revalidados na aquisição
 * do job. Alteração de arquivo/objetivo/escala exige NOVA aprovação.
 * Aprovação precede a execução; lotes não autorizam ações futuras.
 */

export type ApprovalStatus =
  | "PROPOSTA"
  | "AGUARDANDO_APROVACAO"
  | "APROVADA"
  | "REJEITADA"
  | "EXPIRADA"
  | "REVOGADA";

export interface ApprovalRow {
  id: string;
  jobId: string | null;
  operation: string;
  status: string;
  artifactHash: string | null;
  scope: Record<string, unknown> | null;
  environment: string;
  validUntil: Date | null;
  revokedAt: Date | null;
}

export interface ApprovalCheck {
  jobId: string | null;
  operation: string;
  artifactHash: string | null;
  environment: string;
  now: Date;
}

/** Aprovação válida SOMENTE se: APROVADA, dentro da validade, não
 * revogada, hash e ambiente coincidem. */
export function approvalValid(a: ApprovalRow, check: ApprovalCheck): boolean {
  if (a.status !== "APROVADA") return false;
  if (a.revokedAt !== null) return false;
  if (a.validUntil !== null && a.validUntil.getTime() <= check.now.getTime()) return false;
  if (a.artifactHash !== check.artifactHash) return false;
  if (a.environment !== check.environment) return false;
  if (a.operation !== check.operation) return false;
  if (a.jobId !== null && a.jobId !== check.jobId) return false;
  return true;
}

/** Máquina de estados do job (mapeada ao ad_processing_jobs.status). */
export type JobStatus =
  | "PROPOSTA"
  | "AGUARDANDO_APROVACAO"
  | "APROVADA"
  | "EXECUTANDO"
  | "CONCLUIDA"
  | "FALHA"
  | "REJEITADA"
  | "CANCELADA"
  | "EXPIRADA"
  | "REVISAO_NECESSARIA";

export const JOB_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  PROPOSTA: ["AGUARDANDO_APROVACAO", "REJEITADA", "CANCELADA"],
  AGUARDANDO_APROVACAO: ["APROVADA", "REJEITADA", "EXPIRADA", "REVISAO_NECESSARIA"],
  APROVADA: ["EXECUTANDO", "CANCELADA", "EXPIRADA", "REVISAO_NECESSARIA"],
  EXECUTANDO: ["CONCLUIDA", "FALHA", "CANCELADA"],
  CONCLUIDA: [],
  FALHA: ["REVISAO_NECESSARIA"],
  REJEITADA: [],
  CANCELADA: [],
  EXPIRADA: [],
  REVISAO_NECESSARIA: ["AGUARDANDO_APROVACAO", "REJEITADA", "CANCELADA"],
};

export function canTransitionJob(from: JobStatus, to: JobStatus): boolean {
  return JOB_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface JobRow {
  id: string;
  status: string;
  kind: string;
  attempts: number;
  maxAttempts: number;
  leaseUntil: Date | null;
  deadLetter: boolean;
}

/**
 * Job executável SOMENTE com: aprovação válida + status APROVADA +
 * sem lease vigente + não esgotado + não dead-letter. O hash ESPERADO
 * vem do payload do job — a aprovação precisa casar com ele (alteração
 * do artefato exige nova aprovação). Retry NÃO é autônomo.
 */
export function jobExecutable(
  job: JobRow,
  approval: ApprovalRow | null,
  now: Date,
  expectedArtifactHash: string | null = null
): { ok: boolean; reason: string } {
  if (job.deadLetter) return { ok: false, reason: "dead_letter" };
  if (job.status !== "APROVADA") return { ok: false, reason: `status:${job.status}` };
  if (job.leaseUntil && job.leaseUntil.getTime() > now.getTime()) {
    return { ok: false, reason: "lease_vigente" };
  }
  if (job.attempts >= job.maxAttempts) return { ok: false, reason: "tentativas_esgotadas" };
  if (!approval) return { ok: false, reason: "sem_aprovacao" };
  if (!approvalValid(approval, { jobId: job.id, operation: job.kind, artifactHash: expectedArtifactHash, environment: "dev", now })) {
    return { ok: false, reason: "aprovacao_invalida" };
  }
  return { ok: true, reason: "executavel" };
}

/**
 * Claim transacional (regra de negócio pura): entre jobs APROVADA sem
 * lease vigente, exatamente UM worker vence — o UPDATE condicional com
 * lease é a garantia atômica no banco; esta função replica a condição
 * para teste determinístico.
 */
export function claimWinner(
  candidates: JobRow[],
  now: Date
): { winner: JobRow | null; reason: string } {
  const eligible = candidates.filter(
    (j) => j.status === "APROVADA" && !j.deadLetter && (!j.leaseUntil || j.leaseUntil.getTime() <= now.getTime())
  );
  if (eligible.length === 0) return { winner: null, reason: "nenhum_candidato" };
  return { winner: eligible[0], reason: "primeiro_candidato_ordem_determinista" };
}

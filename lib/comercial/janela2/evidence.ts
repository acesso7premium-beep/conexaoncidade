/**
 * PRT 020 ADENDO 003 (JANELA 2) — EVIDÊNCIAS E SNAPSHOTS.
 * Classificação de evidência por origem (data de COLETA ≠ data
 * DECLARADA); snapshots de canais congelados após aprovação (relatórios
 * antigos nunca sobrescritos); separação entre canal disponível e
 * divulgação comprovada.
 */

export type EvidenceKind =
  | "CONTEMPORANEA_AUTOMATICA"
  | "MANUAL_DECLARADA"
  | "LEGADO_IMPORTADO"
  | "RECONSTRUCAO"
  | "FORA_DA_VIGENCIA"
  | "PENDENTE"
  | "AUSENTE"
  | "REJEITADA";

export interface EvidenceInput {
  kind: EvidenceKind;
  declaredAt: Date | null;
  collectedAt: Date;
}

/** Classificação derivada: captura declarada fora da vigência vira FORA_DA_VIGENCIA. */
export function classifyEvidence(
  input: EvidenceInput,
  periodEnd: Date | null
): { classification: EvidenceKind; outsidePeriod: boolean } {
  if (periodEnd && input.declaredAt && input.declaredAt.getTime() > periodEnd.getTime()) {
    return { classification: "FORA_DA_VIGENCIA", outsidePeriod: true };
  }
  return { classification: input.kind, outsidePeriod: false };
}

export interface ChannelSnapshotInput {
  campaignId: string | null;
  channelId: string;
  metricValue: string;
  metricUnit: string | null;
  source: string;
  refDate: string | null;
}

/** Snapshot congelado: após frozen=true nada é sobrescrito (regra do adendo). */
export function snapshotFreezingRule(
  frozen: boolean,
  existingApproved: boolean
): "criar" | "nova_versao" | "bloqueado" {
  if (existingApproved) return "bloqueado";
  if (frozen) return "criar";
  return "nova_versao";
}

/**
 * Público potencial ≠ alcance: número de contatos/grupos NUNCA é
 * apresentado como pessoas alcançadas — apenas como capacidade
 * declarada da fonte, com unidade e data de referência.
 */
export function channelClaimLabel(snapshot: ChannelSnapshotInput): string {
  return `${snapshot.metricValue}${snapshot.metricUnit ? ` ${snapshot.metricUnit}` : ""} (fonte: ${snapshot.source}${snapshot.refDate ? `, ref. ${snapshot.refDate}` : ""})`;
}

/** Soma de canais com públicos sobrepostos NÃO é alcance único. */
export function uniqueReachWarning(sources: string[]): string | null {
  return sources.length > 1
    ? "ATENÇÃO: canais com públicos sobrepostos não devem ser somados como alcance único."
    : null;
}

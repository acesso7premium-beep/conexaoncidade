/**
 * PRT 020 ADENDO 002 — PERMISSÕES PERMANENTES DO AGENTE.
 * Configuração persistida define quais operações a automação executa
 * automaticamente e quais exigem aprovação humana. PADRÃO: aprovação
 * humana para TODAS as operações (nenhuma automação implícita).
 */

export const AGENT_OPERATIONS = [
  "analisar_arquivos",
  "identificar_anunciante",
  "identificar_espacos",
  "gerar_adaptacoes",
  "organizar_espacos",
  "configurar_campanha",
  "gerar_previews",
  "agendar_publicacao",
  "publicar",
  "arquivar_acervo",
  "reprocessar",
  // PRT 020 ADENDO 012 (FASE B) — novas operações de ingestão inteligente
  // (padrão: aprovação humana, como TODAS as operações).
  "classificar_pecas",
  "propor_alocacao",
  "preservar_originais",
  "detectar_duplicados",
] as const;

export type AgentOperation = (typeof AGENT_OPERATIONS)[number];

export type AgentPolicy = "automatico" | "aprovacao_humana";

export interface AgentPermissionRow {
  operation: string;
  policy: string;
}

/** Política efetiva de uma operação (default: aprovação humana). */
export function resolveAgentPolicy(
  permissions: AgentPermissionRow[],
  operation: AgentOperation
): AgentPolicy {
  const row = permissions.find((p) => p.operation === operation);
  return row?.policy === "automatico" ? "automatico" : "aprovacao_humana";
}

export interface PipelineDecision {
  operation: AgentOperation;
  decision: "automatico" | "revisao_humana" | "bloqueado";
  reason: string;
}

/**
 * Decide TODAS as operações de um pipeline contra as políticas:
 * qualquer operação sem política automática vira revisão humana; as
 * demais seguem conforme configurado. 'bloqueado' = modo MANUAL.
 */
export function planPipelineDecisions(
  permissions: AgentPermissionRow[],
  campaignMode: "manual" | "assistido" | "automatico"
): PipelineDecision[] {
  if (campaignMode === "manual") {
    return AGENT_OPERATIONS.map((operation) => ({
      operation,
      decision: "bloqueado" as const,
      reason: "modo MANUAL: automação desativada para esta campanha",
    }));
  }
  return AGENT_OPERATIONS.map((operation) => {
    const policy = resolveAgentPolicy(permissions, operation);
    if (policy === "automatico") {
      return {
        operation,
        decision: "automatico" as const,
        reason: "política permanente do Super Admin: automático",
      };
    }
    return {
      operation,
      decision: "revisao_humana" as const,
      reason:
        campaignMode === "assistido"
          ? "modo ASSISTIDO: proposta gerada, aprovação humana necessária"
          : "política permanente exige aprovação humana",
    };
  });
}

/**
 * Exceção individual: dúvida/incompatibilidade/conflito vai SOMENTE para
 * revisão humana, sem bloquear as demais peças compatíveis.
 */
export function exceptionToReview(
  decision: PipelineDecision,
  detail: unknown
): PipelineDecision {
  return { ...decision, decision: "revisao_humana", reason: `exceção: ${JSON.stringify(detail).slice(0, 120)}` };
}

/**
 * PRT 020 F01–F03 — ADAPTADOR FINANCE SANDBOX (feature flag).
 * NADA aqui fala com serviços reais: nenhum endpoint externo, nenhum
 * ledger concorrente, nenhuma cobrança. Quando desativado (padrão),
 * toda operação é recusada. Quando ativado (SOMENTE com gate G5 +
 * autorização), opera com dados sintéticos rotulados "SANDBOX".
 */

export type FinanceMode = "off" | "sandbox";

export interface FinanceConfig {
  mode: FinanceMode;
}

export interface TestOrderInput {
  proposalId: string;
  /** Rotulo obrigatório de fixture. */
  label: string;
  totalCents: number | null;
}

export interface TestOrder {
  id: string;
  proposalId: string;
  label: string;
  totalCents: number | null;
  status: "PEDIDO_TESTE" | "RECEBIVEL_TESTE" | "CONCILIADO_TESTE";
}

const SANDBOX_PREFIX = "SANDBOX-";

export function financeEnabled(config: FinanceConfig): boolean {
  return config.mode === "sandbox";
}

/** Proposta aceita (fixture) gera pedido de teste — jamais real. */
export function createTestOrder(input: TestOrderInput, config: FinanceConfig): TestOrder {
  if (!financeEnabled(config)) {
    throw new Error("FINANCE_DESATIVADO: adaptador financeiro está fora (gate G5)");
  }
  if (!input.label.startsWith("SANDBOX-") && !input.label.startsWith("FIXTURE-")) {
    throw new Error("FINANCE_ROTULO: dados sintéticos devem ser rotulados SANDBOX/FIXTURE");
  }
  return {
    id: `${SANDBOX_PREFIX}pedido-${input.proposalId}`,
    proposalId: input.proposalId,
    label: input.label,
    totalCents: input.totalCents,
    status: "PEDIDO_TESTE",
  };
}

export interface WebhookEvent {
  idempotencyKey: string;
  orderId: string;
  type: "aprovado" | "recusado" | "cancelado" | "estornado" | "parcial";
  sequence: number;
}

export interface WebhookResult {
  accepted: boolean;
  reason: "ok" | "duplicado" | "fora_de_ordem" | "desconhecido";
}

/**
 * Conciliação sandbox: dedup por chave idempotente; eventos fora de
 * ordem recusados (sequência estritamente crescente por pedido).
 */
export function processTestWebhook(
  event: WebhookEvent,
  state: { lastSequence: Map<string, number>; seenKeys: Set<string> },
  config: FinanceConfig
): WebhookResult {
  if (!financeEnabled(config)) {
    return { accepted: false, reason: "desconhecido" };
  }
  if (state.seenKeys.has(event.idempotencyKey)) {
    return { accepted: false, reason: "duplicado" };
  }
  const last = state.lastSequence.get(event.orderId) ?? 0;
  if (event.sequence !== last + 1) {
    return { accepted: false, reason: "fora_de_ordem" };
  }
  state.seenKeys.add(event.idempotencyKey);
  state.lastSequence.set(event.orderId, event.sequence);
  return { accepted: true, reason: "ok" };
}

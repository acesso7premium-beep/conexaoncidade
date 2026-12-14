/**
 * PRT 019 FASE B — REGRAS COMERCIAIS (funções puras e testáveis).
 * Intervalos SEMI-ABERTOS [início, fim); preços em CENTAVOS (null = sob
 * consulta); reservas só bloqueiam capacidade quando CONFIRMADA; somas
 * exatas por inteiros — sem float.
 */

export interface ReservationPeriod {
  start: Date;
  end: Date;
}

/** Sobreposição semi-aberta: A sobrepõe B sse inícioA < fimB e inícioB < fimA. */
export function periodsOverlap(a: ReservationPeriod, b: ReservationPeriod): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

export interface PriceVersion {
  slotId: string;
  territorySlug: string | null;
  priceCents: number | null;
  validFrom: Date;
  validTo: Date | null;
}

/**
 * Preço vigente (versão mais recente dentro da validade).
 * Retorna null (sob consulta) quando não há preço publicado — NUNCA 0.
 */
export function resolvePrice(
  versions: PriceVersion[],
  slotId: string,
  territory: string | null,
  now: Date = new Date()
): number | null {
  const candidates = versions
    .filter(
      (v) =>
        v.slotId === slotId &&
        (v.territorySlug === territory || v.territorySlug === null) &&
        v.validFrom.getTime() <= now.getTime() &&
        (v.validTo === null || v.validTo.getTime() > now.getTime())
    )
    .sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime());
  if (candidates.length === 0) return null;
  return candidates[0].priceCents;
}

export type ReservationStatus =
  | "SOLICITADA"
  | "EM_ANALISE"
  | "HOLD"
  | "CONFIRMADA"
  | "REJEITADA"
  | "CANCELADA"
  | "EXPIRADA";

/** Transições permitidas (máquina de estados canônica — confirmação humana). */
export const RESERVATION_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  SOLICITADA: ["EM_ANALISE", "REJEITADA", "CANCELADA"],
  EM_ANALISE: ["HOLD", "CONFIRMADA", "REJEITADA", "CANCELADA"],
  HOLD: ["CONFIRMADA", "REJEITADA", "CANCELADA", "EXPIRADA"],
  CONFIRMADA: ["CANCELADA"],
  REJEITADA: [],
  CANCELADA: [],
  EXPIRADA: [],
};

export function canTransition(from: ReservationStatus, to: ReservationStatus): boolean {
  return RESERVATION_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Capacidade: uma reserva só OCUPA o slot quando CONFIRMADA. Duas
 * CONFIRMADAS sobrepostas no mesmo slot = conflito (impede confirmação).
 */
export function hasConfirmedConflict(
  existing: { slotId: string; status: string; periodStart: Date; periodEnd: Date }[],
  candidate: { slotId: string; periodStart: Date; periodEnd: Date }
): boolean {
  return existing.some(
    (r) =>
      r.status === "CONFIRMADA" &&
      r.slotId === candidate.slotId &&
      periodsOverlap(
        { start: r.periodStart, end: r.periodEnd },
        { start: candidate.periodStart, end: candidate.periodEnd }
      )
  );
}

export interface ProposalItem {
  slotId: string;
  periodDays: number;
  priceCents: number | null;
  quantity?: number;
}

/**
 * Total da proposta em centavos (soma exata por inteiros).
 * Qualquer item com preço null ⇒ total null (SOB CONSULTA).
 */
export function proposalTotal(items: ProposalItem[]): number | null {
  let total = 0;
  for (const item of items) {
    if (item.priceCents === null) return null;
    total += item.priceCents * (item.quantity ?? 1);
  }
  return total;
}

/** Formata centavos para exibição — null vira "Sob consulta". */
export function formatPrice(priceCents: number | null): string {
  if (priceCents === null) return "Sob consulta";
  return `R$ ${(priceCents / 100).toFixed(2).replace(".", ",")}`;
}

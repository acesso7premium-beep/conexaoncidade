/**
 * PRT 020 C02 — CALENDÁRIO E CAPACIDADE (agregados públicos).
 * Regras: só CONFIRMADA bloqueia de fato; HOLD ocupa enquanto vigente
 * (expiração libera); capacidade NULL = sem limite configurado →
 * disponibilidade "indisponível" (nunca 0 inventado); slot inativo não
 * é comercializável; janelas semi-abertas [início, fim).
 */

import { periodsOverlap } from "./service";

export interface CapacityConfig {
  slotId: string;
  capacity: number | null;
  exclusivity: boolean;
}

export interface ReservationRow {
  slotId: string;
  status: string;
  periodStart: Date;
  periodEnd: Date;
  holdExpiresAt: Date | null;
}

export interface SlotRow {
  id: string;
  number: number | null;
  status: string;
}

export interface AvailabilityInput {
  slot: SlotRow;
  config: CapacityConfig | null;
  reservations: ReservationRow[];
  start: Date;
  end: Date;
  now: Date;
  /** status que o chamador considera "ativo" para comercialização. */
  activeStatuses?: string[];
}

export interface Availability {
  slotId: string;
  capacity: number | null;
  /** Confirmadas + HOLD vigentes sobrepostas à janela. */
  booked: number;
  /** null quando capacidade não configurada ou slot inativo. */
  available: number | null;
  /** true = slot inativo para comercialização. */
  inactive: boolean;
}

export function computeAvailability(input: AvailabilityInput): Availability {
  const activeStatuses = input.activeStatuses ?? ["ativa", "restaurada", "agendada"];
  const inactive = !activeStatuses.includes(input.slot.status);

  const booked = input.reservations
    .filter((r) => r.slotId === input.slot.id)
    .filter((r) =>
      periodsOverlap(
        { start: r.periodStart, end: r.periodEnd },
        { start: input.start, end: input.end }
      )
    )
    .filter((r) => {
      if (r.status === "CONFIRMADA") return true;
      // HOLD vigente ocupa; expirado não conta (capacidade liberada)
      if (r.status === "HOLD") {
        return r.holdExpiresAt === null || r.holdExpiresAt.getTime() > input.now.getTime();
      }
      return false;
    }).length;

  if (inactive || !input.config || input.config.capacity === null) {
    return { slotId: input.slot.id, capacity: input.config?.capacity ?? null, booked, available: null, inactive };
  }

  return {
    slotId: input.slot.id,
    capacity: input.config.capacity,
    booked,
    available: Math.max(0, input.config.capacity - booked),
    inactive,
  };
}

/** Agrega disponibilidade por período para o calendário público. */
export function buildCalendar(
  slot: SlotRow,
  config: CapacityConfig | null,
  reservations: ReservationRow[],
  ranges: { start: Date; end: Date }[],
  now: Date
): Availability[] {
  return ranges.map((r) => computeAvailability({ slot, config, reservations, start: r.start, end: r.end, now }));
}

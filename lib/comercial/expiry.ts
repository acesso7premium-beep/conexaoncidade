/**
 * PRT 020 C03 — EXPIRAÇÃO AUTOMÁTICA DE HOLD.
 * Funções puras: a transição em si é feita por UPDATE atômico
 * (WHERE status='HOLD' AND hold_expires_at <= now) — idempotente por
 * natureza: só linhas HOLD vencidas mudam, cada uma UMA vez.
 * A corrida expiração × confirmação é resolvida na rota (re-leitura
 * FOR UPDATE dentro da transação de confirmação).
 */

export const DEFAULT_HOLD_TTL_MINUTES = 30;

export interface HoldRow {
  id: string;
  status: string;
  holdExpiresAt: Date | null;
}

/** Hold expirado (relógio do servidor) — não pode mais ser confirmado. */
export function holdExpired(row: HoldRow, now: Date): boolean {
  return row.status === "HOLD" && row.holdExpiresAt !== null && row.holdExpiresAt.getTime() <= now.getTime();
}

/** IDs das linhas que devem transicionar para EXPIRADA (idempotente). */
export function expiredHoldIds(rows: HoldRow[], now: Date): string[] {
  return rows.filter((r) => holdExpired(r, now)).map((r) => r.id);
}

/** TTL efetivo: configuração do slot (se houver) senão o padrão do sistema. */
export function resolveHoldTtlMinutes(configured: number | null | undefined): number {
  if (configured === null || configured === undefined || configured <= 0) {
    return DEFAULT_HOLD_TTL_MINUTES;
  }
  return configured;
}

/** HOLD conta na capacidade enquanto vigente; expirado deixa de contar. */
export function holdOccupiesCapacity(row: HoldRow, now: Date): boolean {
  return row.status === "HOLD" && !holdExpired(row, now);
}

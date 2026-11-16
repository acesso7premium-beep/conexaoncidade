/**
 * ROTAÇÃO DO BANNER SLIDE (PRT 020 A2) — funções puras e testáveis.
 * Mantidas fora do componente client para permitir teste unitário
 * em ambiente node (vitest) sem DOM.
 */

export const DEFAULT_SLIDE_INTERVAL_MS = 5000;

/** Auto-rotação só quando: sem movimento reduzido, sem pausa e há o que rotacionar. */
export function slideShouldAutoRotate(opts: {
  reducedMotion: boolean;
  paused: boolean;
  count: number;
}): boolean {
  return !opts.reducedMotion && !opts.paused && opts.count > 1;
}

/** Índice circular — navegação manual e rotação automática usam o mesmo cálculo. */
export function slideNextIndex(current: number, delta: number, count: number): number {
  if (count <= 1) return 0;
  return (current + delta + count) % count;
}

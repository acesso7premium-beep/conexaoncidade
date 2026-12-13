/**
 * PORTÃO DE FIDELIDADE — data original (PRT 024 FASE D, manual oficial §11).
 *
 * Manual oficial (seção "Bloqueio de publicação"): "Bloquear publicação em
 * caso de data original ausente/incoerente". Aplicado na PONTE DE ESCRITA
 * (fluxo operacional do Conexão ID) — o fluxo editorial nativo não é
 * alterado nesta fase.
 *
 * Mecanismo validado para persistir a data (manual §5.2, lacuna crítica do
 * template JSON): a ponte de transição aceita `data_publicacao_original`
 * confirmada pelo humano e a persiste em `articles.original_published_at`
 * ANTES de publicar — nunca inventada, nunca retroativa.
 */

const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000; // folga de 1 dia p/ fuso

export interface FidelityGateResult {
  ok: boolean;
  /** Mensagem exibível ao operador (honesta, sem detalhes internos). */
  message?: string;
  /** Data validada (parseada) — disponível quando ok ou coerente. */
  date?: Date;
}

/**
 * Coerência da data original: parseável, não no futuro além da folga.
 * Nunca fabrica data; retorna null quando ausente.
 */
export function validateOriginalDate(value: string | Date | null | undefined): {
  date: Date | null;
  incoherent: boolean;
} {
  if (value === null || value === undefined || value === "") return { date: null, incoherent: false };
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return { date: null, incoherent: true };
  if (d.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
    return { date: d, incoherent: true };
  }
  return { date: d, incoherent: false };
}

/**
 * Portão §11 para publicação via ponte.
 * @param currentOriginal  valor atual de articles.original_published_at (ou null)
 * @param confirmedByUser  `data_publicacao_original` enviada na transição (confirmada pelo humano)
 * @returns ok=true somente com data original presente E coerente.
 */
export function fidelityGateForPublish(
  currentOriginal: Date | string | null | undefined,
  confirmedByUser: string | Date | null | undefined
): FidelityGateResult {
  const effective = confirmedByUser ?? currentOriginal ?? null;
  if (effective === null || effective === "") {
    return {
      ok: false,
      message:
        "Publicação bloqueada (manual §11): data original ausente. Confirme a data original da fonte antes de publicar.",
    };
  }
  const { date, incoherent } = validateOriginalDate(effective);
  if (!date || incoherent) {
    return {
      ok: false,
      message:
        "Publicação bloqueada (manual §11): data original incoerente (inválida ou no futuro). Confirme a data original da fonte.",
    };
  }
  return { ok: true, date };
}

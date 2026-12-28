/**
 * PRT 020 ADENDO 004 — OCR LOCAL ESTRUTURADO (FASE D01).
 * tesseract (eng+por) via subprocesso; conteúdo do documento é DADO
 * NÃO CONFIÁVEL, nunca comando. Sugestões com página/trecho/confiança;
 * NADA persiste automaticamente — revisão humana antes de confirmar.
 * Heurísticas determinísticas apenas; baixa confiança → pendência.
 */

export interface OcrSuggestion {
  field: string;
  value: string;
  confidence: "alta" | "media" | "baixa";
  evidence: string;
}

export interface OcrResult {
  text: string;
  suggestions: OcrSuggestion[];
  pending: string[];
}

const PI_RE = /(?:PI|P\.I\.?)\s*[nNº°.]*\s*(\d{1,6}[.,]\d{1,6}|\d{1,6})/;
const CONTRATO_RE = /contrato\s*n?[º°]?\s*(\d{1,6}\/\d{2,4})/i;
const DATA_RE = /(\d{1,2}\/\d{1,2}\/\d{2,4})/g;
const BRUTO_RE = /valor\s*bruto[^\d]*([\d.]+,\d{2})/i;
const COMISSAO_RE = /comiss[ãa]o[^\d]*([\d.]+,\d{2})/i;
const LIQUIDO_RE = /l[íi]quido\s*(?:contratado)?[^\d]*([\d.]+,\d{2})/i;
const VENCIMENTO_RE = /vencimento[^\d]*(\d{1,2}\/\d{1,2}\/\d{2,4})/i;
const COMPETENCIA_RE = /compet[êe]ncia\s*[:\s]*(\d{1,2}\/\d{4})/i;

/** Extrai sugestões do texto OCR (dados não confiáveis → revisão). */
export function extractPiSuggestions(text: string): OcrResult {
  const suggestions: OcrSuggestion[] = [];
  const pending: string[] = [];

  const m = (re: RegExp, field: string, confidence: "alta" | "media" | "baixa") => {
    const match = text.match(re);
    if (match?.[1]) {
      suggestions.push({ field, value: match[1].trim(), confidence, evidence: match[0].trim() });
      return;
    }
    pending.push(field);
  };

  m(PI_RE, "pi_number", "media");
  m(CONTRATO_RE, "contract_ref", "media");
  m(BRUTO_RE, "gross", "media");
  m(COMISSAO_RE, "commission", "media");
  m(LIQUIDO_RE, "net_contract", "media");
  m(VENCIMENTO_RE, "due_date", "media");
  m(COMPETENCIA_RE, "competencia", "media");

  const dates = text.match(DATA_RE) ?? [];
  const uniqueDates = [...new Set(dates)].slice(0, 12);
  suggestions.push({
    field: "datas_encontradas",
    value: uniqueDates.join(" | "),
    confidence: "baixa",
    evidence: "todas as datas do texto — revisão obrigatória",
  });

  return { text, suggestions, pending };
}

/** Normalização de valores para centavos (só depois da revisão humana). */
export function brlToCents(value: string): number | null {
  const clean = value.replace(/\s/g, "");
  const match = clean.match(/^(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/);
  if (!match) return null;
  const int = Number(match[1].replace(/\./g, ""));
  const frac = Number(match[2]);
  if (!Number.isFinite(int) || !Number.isFinite(frac)) return null;
  return int * 100 + frac;
}

/** PI como string: preserva ponto e zeros (ex.: 269.17 → "269.17"). */
export function normalizePiString(value: string): string {
  return value.replace(/\s+/g, "").replace(/^0+(?=\d)/, "");
}

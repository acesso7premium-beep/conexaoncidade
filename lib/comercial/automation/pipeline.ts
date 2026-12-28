/**
 * PRT 020 ADENDO 002 — PIPELINE DE ANÁLISE E ORGANIZAÇÃO (núcleo puro).
 * Entrada: inventário de arquivos analisados (dimensões reais via sharp
 * na rota) + inventário de espaços + políticas. Saída: organização,
 * plano de adaptações e relatório de cobertura. NENHUMA peça é
 * deformada ou cortada: adaptação é sempre contain/letterbox; dúvida
 * (texto/logo/anunciante não identificado) vira EXCEÇÃO para revisão
 * humana, sem bloquear as demais peças.
 */

export interface AnalyzedFile {
  name: string;
  sha256: string;
  width: number;
  height: number;
  /** GIF com mais de 1 frame = animação a preservar. */
  frames: number;
  bytes: number;
  advertiserGuess: string | null;
  /** true quando texto/logo/anunciante NÃO puderam ser identificados com confiança. */
  uncertain: boolean;
}

export interface SlotFormat {
  slotNumber: number;
  slotCode: string;
  width: number;
  height: number;
  /** viewport: desktop|tablet|mobile */
  device: string;
}

export interface CoverageReport {
  totalFiles: number;
  compatible: number;
  reviewExceptions: number;
  missingFormats: { slotNumber: number; slotCode: string; device: string; reason: string }[];
  conflicts: { slotNumber: number; slotCode: string; files: string[] }[];
  organized: { file: string; slotNumber: number; slotCode: string; device: string }[];
  adaptations: { file: string; slotNumber: number; mode: "exata" | "letterbox" | "revisao" }[];
}

/** Razão racional (numerador/denominador por MDC) — PRT 018. */
export function rationalRatio(w: number, h: number): { num: number; den: number } {
  if (h <= 0 || w <= 0) return { num: 0, den: 1 };
  let a = Math.round(w);
  let b = Math.round(h);
  while (b) {
    [a, b] = [b, a % b];
  }
  return { num: Math.round(w) / a, den: Math.round(h) / a };
}

/** Compatibilidade exata (dimensões) ou por razão racional com tolerância. */
export function isCompatible(file: AnalyzedFile, format: SlotFormat, ratioTolerance = 0.02): boolean {
  if (file.width === format.width && file.height === format.height) return true;
  const f = rationalRatio(file.width, file.height);
  const s = rationalRatio(format.width, format.height);
  if (f.den === 0 || s.den === 0) return false;
  const rf = f.num / f.den;
  const rs = s.num / s.den;
  return Math.abs(rf - rs) / rs <= ratioTolerance;
}

/**
 * Plano de adaptação: nunca deforma, nunca corta texto/logo.
 * Razão igual → exata; razão compatível mas dimensões diferentes →
 * letterbox (contain); arquivo incerto → REVISÃO (exceção individual).
 */
export function planAdaptation(
  file: AnalyzedFile,
  format: SlotFormat
): "exata" | "letterbox" | "revisao" {
  if (file.uncertain) return "revisao";
  if (file.width === format.width && file.height === format.height) return "exata";
  return "letterbox";
}

/**
 * Organiza as peças nos espaços numerados compatíveis; peças
 * INCOMPATÍVEIS ou com conflito (mesmo espaço já ocupado no lote) vão
 * para exceção de revisão — as demais seguem normalmente.
 */
export function organizePieces(
  files: AnalyzedFile[],
  formats: SlotFormat[]
): { organized: CoverageReport["organized"]; reviewFiles: string[] } {
  const used = new Set<string>();
  const organized: CoverageReport["organized"] = [];
  const reviewFiles: string[] = [];
  for (const file of files) {
    const candidates = formats.filter((f) => isCompatible(file, f));
    const best = candidates.find((f) => !used.has(`${f.slotNumber}:${f.device}`));
    if (!best) {
      reviewFiles.push(file.name);
      continue;
    }
    used.add(`${best.slotNumber}:${best.device}`);
    organized.push({
      file: file.name,
      slotNumber: best.slotNumber,
      slotCode: best.slotCode,
      device: best.device,
    });
  }
  return { organized, reviewFiles };
}

/** Relatório de cobertura: ausências, conflitos e exceções. */
export function buildCoverageReport(
  files: AnalyzedFile[],
  formats: SlotFormat[],
  requiredSlots: { slotNumber: number; slotCode: string; device: string }[]
): CoverageReport {
  const { organized, reviewFiles } = organizePieces(files, formats);
  const organizedKeys = new Set(organized.map((o) => `${o.slotNumber}:${o.device}`));
  const missingFormats = requiredSlots
    .filter((s) => !organizedKeys.has(`${s.slotNumber}:${s.device}`))
    .map((s) => ({ ...s, reason: "sem peça compatível no lote" }));

  const conflicts: CoverageReport["conflicts"] = [];
  const bySlot = new Map<string, string[]>();
  for (const o of organized) {
    const k = `${o.slotNumber}:${o.device}`;
    const arr = bySlot.get(k) ?? [];
    arr.push(o.file);
    bySlot.set(k, arr);
  }
  for (const [k, arr] of bySlot) {
    if (arr.length > 1) {
      const [slotNumber] = k.split(":");
      conflicts.push({ slotNumber: Number(slotNumber), slotCode: "", files: arr });
    }
  }

  const compatible = files.filter((f) => formats.some((fmt) => isCompatible(f, fmt))).length;
  return {
    totalFiles: files.length,
    compatible,
    reviewExceptions: reviewFiles.length + files.filter((f) => f.uncertain).length,
    missingFormats,
    conflicts: conflicts.map((c) => ({
      ...c,
      slotCode: formats.find((f) => f.slotNumber === c.slotNumber)?.slotCode ?? "",
    })),
    organized,
    adaptations: [],
  };
}

/** Plano de arquivamento no acervo histórico mensal/anual (imutável). */
export function archivePlan(
  campaign: { id: string; name: string },
  year: number,
  month: number
): { campaignId: string; name: string; year: number; month: number; immutable: true } {
  return { campaignId: campaign.id, name: campaign.name, year, month, immutable: true };
}

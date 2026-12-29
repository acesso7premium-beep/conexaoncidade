/**
 * PRT 020 ADENDO 012 — FASE B (INGESTÃO INTELIGENTE): regras PURAS.
 * MIME real por magic bytes (extensão não basta), risco de zip bomb
 * (razão de compressão + totais), deduplicação por SHA-256,
 * CLASSIFICAÇÃO de peça × formato (exato/proporcional/letterbox/
 * crop_sob_revisao/incompatível) com confiança e justificativa
 * EXPLÍCITAS, e proposta de alocação por slot permanente.
 *
 * Política: NENHUMA peça é deformada/cortada automaticamente; crop e
 * upscale exigem revisão humana; 490×150 ≠ 480×150 (G-CAMP-01) — o
 * nº 24 permanece bloqueado sem resposta da agência. Sugestões NUNCA
 * criam vínculos — apenas propostas sob revisão.
 */

/* ------------------------------------------------------------------ */
/* MIME POR MAGIC BYTES (extensão não basta)                           */
/* ------------------------------------------------------------------ */

export type DetectedMime =
  | "image/png"
  | "image/jpeg"
  | "image/gif"
  | "image/webp"
  | "video/mp4"
  | "video/webm";

export function magicMime(bytes: Uint8Array): DetectedMime | null {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return "image/png";
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return "image/webp";
  }
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "video/mp4";
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

/** Extensão declarada vs MIME real — divergência vira FLAG (nunca bloqueio cego). */
export function extensionExpectedMime(ext: string): DetectedMime | null {
  switch (ext.toLowerCase()) {
    case ".png": return "image/png";
    case ".jpg":
    case ".jpeg": return "image/jpeg";
    case ".gif": return "image/gif";
    case ".webp": return "image/webp";
    case ".mp4": return "video/mp4";
    case ".webm": return "video/webm";
    default: return null;
  }
}

export function mimeMismatch(ext: string, detected: DetectedMime | null): {
  mismatch: boolean;
  detail: string;
} {
  const expected = extensionExpectedMime(ext);
  if (!detected) return { mismatch: true, detail: "mime_nao_reconhecido" };
  if (expected && expected !== detected) {
    return { mismatch: true, detail: `extensao_${ext}_mas_conteudo_${detected}` };
  }
  return { mismatch: false, detail: "mime_coincide" };
}

/* ------------------------------------------------------------------ */
/* ZIP BOMB (razão de compressão + totais)                             */
/* ------------------------------------------------------------------ */

export const ZIP_MAX_COMPRESSION_RATIO = 200; // razão > 200x com volume real = suspeito
export const ZIP_RATIO_MIN_UNCOMPRESSED = 1024 * 1024; // só julga a partir de 1 MB
export const ZIP_TOTAL_UNCOMPRESSED_CAP = 250 * 1024 * 1024; // 250 MB por lote

export function zipBombRisk(compressed: number, uncompressed: number): {
  bomb: boolean;
  reason: string;
} {
  if (uncompressed > 0 && compressed > 0 && uncompressed >= ZIP_RATIO_MIN_UNCOMPRESSED) {
    const ratio = uncompressed / compressed;
    if (ratio > ZIP_MAX_COMPRESSION_RATIO) {
      return { bomb: true, reason: `razao_compressao_${Math.round(ratio)}x_suspeita` };
    }
  }
  return { bomb: false, reason: "ok" };
}

export function zipTotalOverCap(runningTotal: number, extra: number): {
  over: boolean;
  reason: string;
} {
  if (runningTotal + extra > ZIP_TOTAL_UNCOMPRESSED_CAP) {
    return { over: true, reason: `total_descompactado_acima_de_${ZIP_TOTAL_UNCOMPRESSED_CAP / (1024 * 1024)}MB` };
  }
  return { over: false, reason: "ok" };
}

/* ------------------------------------------------------------------ */
/* DEDUP POR SHA-256                                                   */
/* ------------------------------------------------------------------ */

export interface HashedFile {
  name: string;
  sha256: string;
}

export function dedupBySha256(files: HashedFile[]): {
  unique: HashedFile[];
  duplicates: { sha256: string; names: string[] }[];
} {
  const byHash = new Map<string, HashedFile[]>();
  for (const f of files) {
    const list = byHash.get(f.sha256) ?? [];
    list.push(f);
    byHash.set(f.sha256, list);
  }
  const unique: HashedFile[] = [];
  const duplicates: { sha256: string; names: string[] }[] = [];
  for (const [sha256, list] of byHash) {
    unique.push(list[0]);
    if (list.length > 1) duplicates.push({ sha256, names: list.map((f) => f.name) });
  }
  return { unique, duplicates };
}

/* ------------------------------------------------------------------ */
/* CLASSIFICAÇÃO peça × formato (método explícito: razão racional      */
/* por inteiros via MDC + tolerância documentada de 2%)                */
/* ------------------------------------------------------------------ */

export type PieceClass =
  | "exato"
  | "proporcional"
  | "letterbox"
  | "crop_sob_revisao"
  | "incompativel"
  | "incompativel_agencia";

export interface PieceFile {
  name: string;
  sha256: string;
  width: number;
  height: number;
  /** GIF/vídeo com mais de 1 frame = animação a preservar. */
  frames: number;
  animated: boolean;
  mime: DetectedMime | null;
  bytes: number;
}

export interface SlotFormatView {
  slotNumber: number;
  slotCode: string;
  slotName: string;
  device: "desktop" | "tablet" | "mobile";
  width: number;
  height: number;
}

export interface Classification {
  file: string;
  slotNumber: number;
  slotCode: string;
  device: string;
  kind: PieceClass;
  /** 0..1 — regra determinística documentada; nunca inferência opaca. */
  confidence: number;
  justification: string;
  /** Formato nominal do espaço (w×h). */
  width: number;
  height: number;
}

const RATIO_TOLERANCE = 0.02;
const RATIO_SOFT_LIMIT = 0.1;

/** Razão racional por inteiros (MDC) — PRT 018. */
export function rationalRatio(w: number, h: number): { num: number; den: number } {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return { num: 0, den: 1 };
  let a = Math.round(w);
  let b = Math.round(h);
  const aa = a;
  const bb = b;
  while (b) [a, b] = [b, a % b];
  return { num: aa / a, den: bb / a };
}

function ratioDiff(rf: { num: number; den: number }, rs: { num: number; den: number }): number {
  if (rf.den === 0 || rs.den === 0) return Number.POSITIVE_INFINITY;
  const a = rf.num / rf.den;
  const b = rs.num / rs.den;
  return Math.abs(a - b) / b;
}

/**
 * Classifica UMA peça contra UM formato nominal. Regras (determinísticas):
 * - 490×150 vs 480×150 → incompativel_agencia (G-CAMP-01 — bloqueio do nº 24);
 * - dimensões iguais → exato (1.0);
 * - razão racional IDÊNTICA → proporcional (0.95; resample contain);
 * - razão até 2% → letterbox (0.8) se a peça cobre o nominal (≥ nas duas
 *   dimensões) senão crop_sob_revisao (0.5 — preencher exigiria upscale
 *   ou corte, PROIBIDOS sem humano);
 * - razão entre 2% e 10% → letterbox (0.65) com barras maiores; senão crop_sob_revisao;
 * - razão > 10% → incompativel (1.0).
 * Animações: preservadas apenas em derivados exato/proporcional; estáticos marcados.
 */
export function classifyForFormat(file: PieceFile, format: SlotFormatView): Classification {
  const base = {
    file: file.name,
    slotNumber: format.slotNumber,
    slotCode: format.slotCode,
    device: format.device,
    width: format.width,
    height: format.height,
  };

  // G-CAMP-01: 490×150 NÃO é 480×150 — bloqueio do nº 24 até a agência.
  const agencyDivergence =
    (file.width === 490 && file.height === 150 && format.width === 480 && format.height === 150) ||
    (file.width === 480 && file.height === 150 && format.width === 490 && format.height === 150);
  if (agencyDivergence) {
    return {
      ...base,
      kind: "incompativel_agencia",
      confidence: 1,
      justification:
        "Divergência G-CAMP-01: 490×150 ≠ 480×150 (a agência ainda não confirmou o formato). Espaço nº 24 permanece SEM vínculo até resposta real — nenhuma adaptação automática.",
    };
  }

  if (file.width === format.width && file.height === format.height) {
    return {
      ...base,
      kind: "exato",
      confidence: 1,
      justification: `Dimensões idênticas ao nominal ${format.width}×${format.height} (${format.device}). Nenhuma transformação necessária.${
        file.animated ? " Animação preservada integralmente." : ""
      }`,
    };
  }

  const rf = rationalRatio(file.width, file.height);
  const rs = rationalRatio(format.width, format.height);
  const diff = ratioDiff(rf, rs);
  const animNote =
    file.animated && diff === 0
      ? " Animação preservada (resample contain)."
      : file.animated
        ? " ANIMAÇÃO: derivado estático rotulado; movimento preservado apenas no original."
        : "";

  if (diff === 0) {
    return {
      ...base,
      kind: "proporcional",
      confidence: 0.95,
      justification: `Mesma razão racional ${rf.num}:${rf.den} do nominal ${rs.num}:${rs.den} (dimensões ${file.width}×${file.height}). Resample contain, sem deformação.${animNote}`,
    };
  }

  const covers = file.width >= format.width && file.height >= format.height;
  if (diff <= RATIO_TOLERANCE) {
    return {
      ...base,
      kind: covers ? "letterbox" : "crop_sob_revisao",
      confidence: covers ? 0.8 : 0.5,
      justification: covers
        ? `Razão ${rf.num}:${rf.den} × nominal ${rs.num}:${rs.den} (diferença ${(diff * 100).toFixed(2)}% ≤ 2%). Letterbox (contain) sem corte; legibilidade no nominal exige confirmação visual.${animNote}`
        : `Razão próxima (${(diff * 100).toFixed(2)}%), mas a peça é MENOR que o nominal — preencher exigiria upscale ou corte (proibidos sem revisão humana).${animNote}`,
    };
  }

  if (diff <= RATIO_SOFT_LIMIT) {
    return {
      ...base,
      kind: covers ? "letterbox" : "crop_sob_revisao",
      confidence: covers ? 0.65 : 0.45,
      justification: covers
        ? `Razão ${rf.num}:${rf.den} × nominal ${rs.num}:${rs.den} (diferença ${(diff * 100).toFixed(2)}% entre 2% e 10%). Letterbox com barras proporcionais; revisão humana obrigatória antes de qualquer vínculo.${animNote}`
        : `Razão entre 2% e 10% E peça menor que o nominal — exige upscale/corte (revisão humana).${animNote}`,
    };
  }

  return {
    ...base,
    kind: "incompativel",
    confidence: 1,
    justification: `Razão ${rf.num}:${rf.den} × nominal ${rs.num}:${rs.den} (diferença ${(diff * 100).toFixed(2)}% > 10%). Incompatível — nenhuma adaptação automática.`,
  };
}

/* ------------------------------------------------------------------ */
/* PROPOSTA DE ALOCAÇÃO (sugestão — NUNCA vínculo automático)          */
/* ------------------------------------------------------------------ */

export interface AllocationProposal {
  file: string;
  sha256: string;
  best: Classification | null;
  alternativas: Classification[];
  requiresHuman: boolean;
  humanReason: string | null;
  capacityNote: string | null;
}

export function buildAllocationProposal(
  files: PieceFile[],
  formats: SlotFormatView[],
  capacityBySlot: Map<number, number | null>,
  opts: { windowNote?: string } = {}
): AllocationProposal[] {
  const kindRank: Record<PieceClass, number> = {
    exato: 0,
    proporcional: 1,
    letterbox: 2,
    crop_sob_revisao: 3,
    incompativel_agencia: 4,
    incompativel: 5,
  };

  return files.map((file) => {
    const classes = formats
      .map((f) => classifyForFormat(file, f))
      .sort((a, b) => kindRank[a.kind] - kindRank[b.kind] || b.confidence - a.confidence);
    const viable = classes.filter((c) => c.kind !== "incompativel");
    const best = viable[0] ?? null;
    const requiresHuman = !best || best.kind === "crop_sob_revisao" || best.kind === "incompativel_agencia";
    const humanReason = requiresHuman
      ? best?.kind === "incompativel_agencia"
        ? "Divergência G-CAMP-01 (480 vs 490) — aguarda agência."
        : best?.kind === "crop_sob_revisao"
          ? "Preencher o espaço exigiria upscale/corte — proibido sem humano."
          : "Nenhum formato compatível no inventário atual."
      : null;
    const capacity = best ? (capacityBySlot.get(best.slotNumber) ?? null) : null;
    const capacityNote = best
      ? capacity === null || capacity === undefined
        ? `Espaço ${best.slotNumber}: capacidade NÃO configurada (sob consulta) — sem vínculo automático.`
        : capacity === 0
          ? `Espaço ${best.slotNumber}: sem vaga configurada (capacidade 0).`
          : `Espaço ${best.slotNumber}: capacidade ${capacity} (revisar ocupação no período antes de vincular).`
      : null;
    return {
      file: file.name,
      sha256: file.sha256,
      best,
      alternativas: classes.slice(1, 4),
      requiresHuman,
      humanReason,
      capacityNote: best ? `${capacityNote}${opts.windowNote ? ` ${opts.windowNote}` : ""}` : null,
    };
  });
}

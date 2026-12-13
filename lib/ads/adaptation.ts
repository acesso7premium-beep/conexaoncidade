/**
 * PRT 010 FASE K — CENTRAL DE ADAPTAÇÃO GRÁFICA (núcleo determinístico).
 *
 * Processamento 100% local, sem dependências externas e sem IA:
 *  - detecção de dimensões por header (PNG/JPEG/GIF/WebP);
 *  - catálogo de formatos reais do Ecossistema (K.3);
 *  - plano de adaptação por canvas (contain-pad / cover-crop / exato) —
 *    nunca deformação, nunca corte de informação essencial;
 *  - manifest SHA-256 e idempotência por hash de origem+alvo.
 *
 * A rasterização em si é feita no CLIENTE (canvas nativo do navegador —
 * determinístico e gratuito) ou no deploy via ImageMagick (FASE H).
 */
import { createHash } from "node:crypto";

/** Dimensões em pixels (catálogo K.3 — referências iniciais). */
export interface AdFormat {
  key: string;
  width: number;
  height: number;
  label: string;
}

/** Catálogo de formatos publicitários (priorizado pelas dimensões reais do Ecossistema). */
export const AD_FORMATS: readonly AdFormat[] = [
  { key: "mobile-banner", width: 320, height: 50, label: "Banner mobile" },
  { key: "mobile-large", width: 320, height: 100, label: "Mobile grande (MOBILE-ANCHOR)" },
  { key: "rectangle", width: 300, height: 250, label: "Retângulo" },
  { key: "rectangle-large", width: 336, height: 280, label: "Retângulo grande" },
  { key: "square", width: 250, height: 250, label: "Quadrado" },
  { key: "horizontal", width: 468, height: 60, label: "Banner horizontal" },
  { key: "leaderboard", width: 728, height: 90, label: "Leaderboard" },
  { key: "superbanner", width: 970, height: 90, label: "Superbanner" },
  { key: "billboard", width: 970, height: 250, label: "Billboard (HOME-01)" },
  { key: "skyscraper", width: 160, height: 600, label: "Skyscraper" },
  { key: "half-page", width: 300, height: 600, label: "Half Page (sidebar)" },
  { key: "vertical", width: 300, height: 1050, label: "Vertical" },
] as const;

export interface Dimensions {
  width: number;
  height: number;
}

export type FitMode = "contain-pad" | "cover-crop" | "exact";

export interface AdaptationPlan {
  source: Dimensions;
  sourceHash: string;
  target: AdFormat;
  fit: FitMode;
  /** Fator de escala uniforme aplicado (1 = original; nunca deforma). */
  scale: number;
  /** Região de origem usada (cover-crop) — null = peça inteira. */
  crop: { x: number; y: number; width: number; height: number } | null;
  /** Posição do conteúdo no canvas alvo (contain-pad). */
  offset: { x: number; y: number } | null;
  /** Cor de preenchimento (contain-pad) — amostrada do canto da origem. */
  background: string | null;
  idempotencyKey: string;
}

/** Detecta dimensões pelos headers (PNG/JPEG/GIF/WebP). Sem libs externas. */
export function detectDimensions(buf: Buffer): Dimensions | null {
  if (buf.length < 10) return null;
  // PNG — assinatura + IHDR (largura/altura em big-endian nos bytes 16..24)
  if (
    buf.length >= 24 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // GIF — "GIF87a"/"GIF89a" + dimensões little-endian (bytes 6..10)
  const gif = buf.subarray(0, 6).toString("ascii");
  if (gif === "GIF87a" || gif === "GIF89a") {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  // JPEG — percorre segmentos até SOF (nunca confia em EXIF para dimensões)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) return null;
      i += 2 + len;
    }
    return null;
  }
  // WebP — "RIFF....WEBP" + chunk VP8X (24 bits little-endian +1) ou VP8 /VP8L
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    if (buf.subarray(12, 16).toString("ascii") === "VP8X" && buf.length >= 30) {
      const w = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1;
      const h = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1;
      return { width: w, height: h };
    }
    if (buf.subarray(12, 16).toString("ascii") === "VP8 " && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { width: w, height: h };
    }
    return null;
  }
  return null;
}

/** Plano de adaptação — escolhe o fit mais fiel (nunca deforma). */
export function planAdaptation(
  source: Dimensions,
  sourceHash: string,
  target: AdFormat,
  background: string | null = null
): AdaptationPlan {
  const idempotencyKey = createHash("sha256")
    .update(`${sourceHash}:${target.key}:${source.width}x${source.height}`)
    .digest("hex");
  const sx = target.width / source.width;
  const sy = target.height / source.height;

  // Proporções próximas (≤6%) → "exact" (escala uniforme quase perfeita).
  if (Math.abs(sx - sy) <= 0.06 && sx > 0.5 && sy > 0.5) {
    return {
      source,
      sourceHash,
      target,
      fit: "exact",
      scale: Math.min(sx, sy),
      crop: null,
      offset: null,
      background: null,
      idempotencyKey,
    };
  }

  // Origem menor que o alvo em ambos os eixos → contain-pad (respiro na cor do fundo).
  if (source.width <= target.width && source.height <= target.height) {
    return {
      source,
      sourceHash,
      target,
      fit: "contain-pad",
      scale: 1,
      crop: null,
      offset: {
        x: Math.round((target.width - source.width) / 2),
        y: Math.round((target.height - source.height) / 2),
      },
      background,
      idempotencyKey,
    };
  }

  // Origem maior → contain-pad reduzido (escala uniforme mantém legibilidade).
  const scale = Math.min(target.width / source.width, target.height / source.height);
  const w = Math.round(source.width * scale);
  const h = Math.round(source.height * scale);
  return {
    source,
    sourceHash,
    target,
    fit: "contain-pad",
    scale,
    crop: null,
    offset: {
      x: Math.round((target.width - w) / 2),
      y: Math.round((target.height - h) / 2),
    },
    background,
    idempotencyKey,
  };
}

/** Manifest SHA-256 da adaptação (origem + plano + alvo). */
export function adaptationManifest(plan: AdaptationPlan, outputHash: string) {
  return {
    schema: "central-adaptacao-grafica/v1",
    source: plan.source,
    sourceHash: plan.sourceHash,
    target: plan.target,
    fit: plan.fit,
    scale: plan.scale,
    crop: plan.crop,
    offset: plan.offset,
    background: plan.background,
    outputHash,
    idempotencyKey: plan.idempotencyKey,
    generatedAt: new Date().toISOString(),
  };
}

/** Sha256 hex de um buffer. */
export function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

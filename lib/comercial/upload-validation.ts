/**
 * PRT 020 D04 — VALIDAÇÃO DE UPLOAD DE PEÇAS (puro, testável).
 * Extensão e MIME conferidos; dimensões validadas contra os formatos
 * permitidos do slot (reutiliza a validação racional do PRT 018);
 * conteúdo ativo (HTML/SVG com script) recusado; tamanho limitado.
 */

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export const ALLOWED_MIME: Record<string, boolean> = {
  "image/png": true,
  "image/jpeg": true,
  "image/gif": true,
  "image/webp": true,
};

export const ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];

export interface UploadCheckInput {
  filename: string;
  mime: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  /** pares [w, h] permitidos para o slot (razões racionais, PRT 018). */
  allowedDimensions?: { width: number; height: number }[];
}

export interface UploadCheck {
  ok: boolean;
  reason: string;
}

export function validateUpload(input: UploadCheckInput): UploadCheck {
  const ext = input.filename.includes(".")
    ? input.filename.slice(input.filename.lastIndexOf(".")).toLowerCase()
    : "";
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return { ok: false, reason: "extensao_nao_permitida" };
  }
  if (!ALLOWED_MIME[input.mime]) {
    return { ok: false, reason: "mime_nao_permitido" };
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: "tamanho_invalido" };
  }
  if (input.allowedDimensions && input.width && input.height) {
    const match = input.allowedDimensions.some(
      (d) => d.width === input.width && d.height === input.height
    );
    if (!match) {
      return { ok: false, reason: "dimensoes_fora_do_formato" };
    }
  }
  return { ok: true, reason: "valido" };
}

/** Nome opaco de armazenamento (nunca o nome original do anunciante). */
export function opaqueFilename(original: string, hash: string): string {
  const ext = original.includes(".")
    ? original.slice(original.lastIndexOf(".")).toLowerCase()
    : "";
  return `${hash}${ext}`;
}

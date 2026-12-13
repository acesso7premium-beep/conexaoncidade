/**
 * NETWORK — Banco central de mídia (C4 §15).
 *
 * Deduplicação por SHA-256 (um arquivo pode ser referenciado por N
 * releases), validação de tipo/tamanho, quotas configuráveis, remoção
 * de metadados privados (orientação: nunca persistir EXIF), URLs
 * temporárias (mock nesta fase).
 */
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { mediaAssets, type mediaKind, type mediaVisibility } from "@/lib/db/schema/journalistic";

export interface MediaUploadInput {
  institutionId: string;
  kind: (typeof mediaKind.enumValues)[number];
  name: string;
  mimeType: string;
  buffer: Uint8Array;
  rights?: string | null;
  credits?: string | null;
  author?: string | null;
  visibility?: (typeof mediaVisibility.enumValues)[number];
  availableUntil?: Date | null;
}

/** Limites de homologação (configuráveis — §15 "quotas configuráveis"). */
export const MEDIA_LIMITS = {
  maxSizeBytes: 10 * 1024 * 1024, // 10 MB
  allowedMime: new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "audio/mpeg",
    "application/pdf",
  ]),
  /** Tipos que NUNCA são aceitos (executáveis/scripts/arquivos). */
  blockedMime: new Set([
    "application/javascript",
    "text/html",
    "application/x-httpd-php",
    "application/x-sh",
    "application/x-msdownload",
  ]),
};

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

/** Verifica assinatura (magic bytes) básica — bloqueia upload malicioso. */
export function hasValidSignature(buffer: Uint8Array, mimeType: string): boolean {
  const head = (len: number) => Array.from(buffer.slice(0, len));
  const startsWith = (bytes: number[]) =>
    head(bytes.length).every((b, i) => b === bytes[i]);
  if (mimeType === "image/jpeg") return startsWith([0xff, 0xd8, 0xff]);
  if (mimeType === "image/png") return startsWith([0x89, 0x50, 0x4e, 0x47]);
  if (mimeType === "image/webp") return startsWith([0x52, 0x49, 0x46, 0x46]);
  if (mimeType === "image/gif") return startsWith([0x47, 0x49, 0x46, 0x38]);
  if (mimeType === "video/mp4") return head(12).slice(4, 12).every((b, i) => b === [0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d][i]);
  if (mimeType === "audio/mpeg") return startsWith([0xff, 0xfb]) || startsWith([0x49, 0x44, 0x33]);
  if (mimeType === "application/pdf") return startsWith([0x25, 0x50, 0x44, 0x46]);
  return false;
}

/** Registra mídia com deduplicação por SHA-256 (sem persistir metadados privados). */
export async function registerMedia(input: MediaUploadInput): Promise<{ id: string; deduplicated: boolean }> {
  // Validação PURA primeiro (independe de banco — fail-fast):
  if (input.buffer.byteLength > MEDIA_LIMITS.maxSizeBytes) {
    throw new MediaValidationError(`arquivo acima do limite de ${MEDIA_LIMITS.maxSizeBytes / 1024 / 1024} MB`);
  }
  if (MEDIA_LIMITS.blockedMime.has(input.mimeType)) {
    throw new MediaValidationError("tipo de arquivo bloqueado por segurança");
  }
  if (!MEDIA_LIMITS.allowedMime.has(input.mimeType)) {
    throw new MediaValidationError(`tipo MIME não suportado: ${input.mimeType}`);
  }
  if (!hasValidSignature(input.buffer, input.mimeType)) {
    throw new MediaValidationError("assinatura do arquivo não confere com o MIME declarado");
  }

  const db = getDb();
  if (!db) throw new Error("Banco indisponível");

  const sha256 = createHash("sha256").update(input.buffer).digest("hex");

  const existing = await db.query.mediaAssets.findFirst({
    where: eq(mediaAssets.sha256, sha256),
  });
  if (existing) {
    // Deduplicação: mesmo arquivo referenciado novamente (sem nova cópia).
    return { id: existing.id, deduplicated: true };
  }

  const [row] = await db
    .insert(mediaAssets)
    .values({
      institutionId: input.institutionId,
      kind: input.kind,
      name: input.name,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.byteLength,
      sha256,
      rights: input.rights ?? null,
      credits: input.credits ?? null,
      author: input.author ?? null,
      visibility: input.visibility ?? "privado",
      availableUntil: input.availableUntil ?? null,
    })
    .returning({ id: mediaAssets.id });
  return { id: row.id, deduplicated: false };
}

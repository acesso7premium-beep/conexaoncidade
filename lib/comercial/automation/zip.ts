/**
 * PRT 020 ADENDO 002 — LEITOR ZIP MÍNIMO E SEGURO (sem dependências).
 * Lê apenas o Central Directory (EOCD) para LISTAR entradas e extrair
 * conteúdo, com proteção contra path traversal (../, absolutos),
 * limite de tamanho e de entradas. Nenhum código é executado a partir
 * do arquivo. Bytes = dados não confiáveis.
 */

export interface ZipEntry {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
  offset: number;
  method: number;
}

export const MAX_ZIP_ENTRIES = 200;
export const MAX_ENTRY_UNCOMPRESSED = 50 * 1024 * 1024; // 50 MB por entrada

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZipError";
  }
}

function u16(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}
function u32(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function safeName(name: string): string {
  if (name.includes("\0")) throw new ZipError("nome com caractere nulo");
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/")) throw new ZipError("caminho absoluto no zip");
  const parts = normalized.split("/");
  if (parts.some((p) => p === "..")) throw new ZipError("path traversal no zip");
  return normalized;
}

/** Lista as entradas do Central Directory (EOCD). */
export function listZipEntries(bytes: Uint8Array): ZipEntry[] {
  if (bytes.length < 22) throw new ZipError("arquivo pequeno demais");
  let eocd = -1;
  const minScan = Math.max(0, bytes.length - 22 - 65535);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (u32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError("EOCD não encontrado");
  const total = u16(bytes, eocd + 10);
  if (total > MAX_ZIP_ENTRIES) throw new ZipError(`entradas demais: ${total}`);
  const cdOffset = u32(bytes, eocd + 16);
  const entries: ZipEntry[] = [];
  let p = cdOffset;
  for (let n = 0; n < total; n++) {
    if (u32(bytes, p) !== 0x02014b50) throw new ZipError("central directory corrompido");
    const method = u16(bytes, p + 10);
    const compressedSize = u32(bytes, p + 20);
    const uncompressedSize = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    const localOffset = u32(bytes, p + 42);
    const name = safeName(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)));
    if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED) {
      throw new ZipError(`entrada grande demais: ${name}`);
    }
    entries.push({ name, compressedSize, uncompressedSize, offset: localOffset, method });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Extrai UMA entrada (somente STORE/ DEFLATE; raw deflate não suportado). */
export async function extractZipEntry(
  bytes: Uint8Array,
  entry: ZipEntry
): Promise<Uint8Array> {
  const o = entry.offset;
  if (u32(bytes, o) !== 0x04034b50) throw new ZipError("local header corrompido");
  const nameLen = u16(bytes, o + 26);
  const extraLen = u16(bytes, o + 28);
  const dataStart = o + 30 + nameLen + extraLen;
  const comp = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) {
    return comp.slice();
  }
  if (entry.method === 8) {
    // ZIP usa RAW deflate: DecompressionStream("deflate-raw") consome
    // direto os bytes comprimidos, sem header zlib nem adler32.
    const stream = new Blob([comp as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new ZipError(`método de compressão não suportado: ${entry.method}`);
}

/** Extensões aceitas na importação em lote (imagens/GIF; zip aninhado não). */
export const IMPORTABLE_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".webm",
]);

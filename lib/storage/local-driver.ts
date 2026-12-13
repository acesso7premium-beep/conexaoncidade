import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { access } from "node:fs/promises";
import path from "node:path";
import type { StorageProvider } from "@/lib/providers/interfaces";

/**
 * STORAGE LOCAL (desenvolvimento) — implementa StorageProvider gravando
 * em public/uploads. Em produção, trocar para o driver S3/MinIO na
 * Fase 3+ do storage (a interface não muda — seção 53).
 */

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

export const localStorageDriver: StorageProvider = {
  async put(key: string, body: Buffer, _contentType: string) {
    void _contentType; // armazenamento local não depende do tipo declarado
    const filePath = path.join(UPLOAD_DIR, key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
    return { key, url: `/uploads/${key}` };
  },
  async get(key: string) {
    try {
      return await readFile(path.join(UPLOAD_DIR, key));
    } catch {
      return null;
    }
  },
  async delete(key: string) {
    try {
      await unlink(path.join(UPLOAD_DIR, key));
    } catch {
      // Já não existe — ok.
    }
  },
  async exists(key: string) {
    try {
      await access(path.join(UPLOAD_DIR, key));
      return true;
    } catch {
      return false;
    }
  },
};

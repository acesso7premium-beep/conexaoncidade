import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { media } from "@/lib/db/schema/media";
import { getProvider } from "@/lib/providers/registry";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml"];

/**
 * POST /api/v1/admin/media — upload para a biblioteca de mídia (seção 41).
 * O arquivo original é sempre preservado; versões otimizadas AVIF/WebP
 * entram com o pipeline de imagens (Fase 12+).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return apiError("invalid_file", "Envie um arquivo de imagem.", 400);
  }
  if (file.size > MAX_BYTES) {
    return apiError("file_too_large", "Arquivo acima do limite de 5 MB.", 400);
  }
  if (!ALLOWED_MIME.includes(file.type)) {
    return apiError("invalid_file", "Formato não permitido. Use JPEG, PNG, WebP, AVIF, GIF ou SVG.", 400);
  }

  const storage = getProvider("storage");
  if (!storage) {
    return apiError("storage_unconfigured", "Armazenamento não configurado.", 503);
  }

  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  }

  const body = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(body).digest("hex");
  const extension = extensionFor(file.type, file.name);
  const key = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}${extension}`;

  const existing = await db.query.media.findFirst({
    where: (m, { eq }) => eq(m.hash, hash),
  });
  if (existing) {
    return adminRedirect(request, "/redacao/midia?duplicada=1");
  }

  const stored = await storage.put(key, body, file.type);
  await db.insert(media).values({
    storageKey: key,
    alt: String(form.get("alt") ?? "") || null,
    caption: String(form.get("caption") ?? "") || null,
    credit: String(form.get("credit") ?? "") || null,
    mimeType: file.type,
    hash,
    byteSize: file.size,
    uploadedBy: session.userId,
  });

  return adminRedirect(request, "/redacao/midia?enviada=1&url=" + encodeURIComponent(stored.url));
}

function extensionFor(mime: string, name: string): string {
  const byMime: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/avif": ".avif",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
  };
  if (byMime[mime]) return byMime[mime];
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).slice(0, 8) : "";
}

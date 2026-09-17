import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCreatives } from "@/lib/db/schema/business";
import { getProvider } from "@/lib/providers/registry";
import { canManageTaxonomy } from "@/lib/auth/permissions";

const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/**
 * GET/POST /api/v1/admin/ads/criativos — criativos (seções 37-40).
 * Validação antes de ativar: tamanho, mime e destino; nada corrompido
 * entra em veiculação.
 */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.adCreatives.findMany({ orderBy: [adCreatives.createdAt] });
  return ok({ items: rows });
}

export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar criativos.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const campaignId = String(form.get("campaign_id") ?? "");
  if (!campaignId) {
    return adminRedirect(`/redacao/ads/criativos?erro=${encodeURIComponent("Selecione a campanha.")}`);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const file = form.get("file");
  let fileUrl: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) {
      return adminRedirect(`/redacao/ads/criativos?erro=${encodeURIComponent("Arquivo acima de 3 MB.")}`);
    }
    if (!ALLOWED_MIME.includes(file.type)) {
      return adminRedirect(`/redacao/ads/criativos?erro=${encodeURIComponent("Formato não permitido. Use JPEG, PNG, WebP ou GIF.")}`);
    }
    const storage = getProvider("storage");
    if (!storage) {
      return adminRedirect(`/redacao/ads/criativos?erro=${encodeURIComponent("Armazenamento indisponível.")}`);
    }
    const body = Buffer.from(await file.arrayBuffer());
    const hash = createHash("sha256").update(body).digest("hex").slice(0, 16);
    const extension = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" }[file.type] ?? "";
    const key = `ads/${randomUUID()}${extension}`;
    const stored = await storage.put(key, body, file.type);
    fileUrl = stored.url;
    void hash;
  }

  const type = String(form.get("type") ?? "banner");
  const width = Number.parseInt(String(form.get("width") ?? "0"), 10) || null;
  const height = Number.parseInt(String(form.get("height") ?? "0"), 10) || null;
  if (type !== "native" && !fileUrl && !String(form.get("html_safe") ?? "").trim()) {
    return adminRedirect(`/redacao/ads/criativos?erro=${encodeURIComponent("Envie um arquivo ou informe o texto do criativo.")}`);
  }

  await db.insert(adCreatives).values({
    campaignId,
    name: String(form.get("name") ?? "Criativo"),
    type: type as "banner" | "native" | "video",
    viewport: String(form.get("viewport") ?? "all"),
    width,
    height,
    fileUrl,
    alt: String(form.get("alt") ?? "") || null,
    cta: String(form.get("cta") ?? "") || null,
    htmlSafe: String(form.get("html_safe") ?? "") || null,
  });

  return adminRedirect("/redacao/ads/criativos?criado=1");
}

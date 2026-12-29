import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { adImportLotes } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { privateLoteDir, safePreviewFileName } from "@/lib/comercial/janela2/previews";

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/**
 * PRT 020 ADENDO 012 — FASE B: ARQUIVOS PRIVADOS DO LOTE.
 * GET /api/v1/admin/ads/automacao/lotes/[id]/arquivo?tipo=original|preview&nome=...
 * Originais e previews NUNCA ficam em public/ — servidos SOMENTE aqui,
 * com sessão + RBAC, nome validado (sha256 hex) e cache privado.
 * LGPD: sem URL pública de original; sem vazamento cruzado.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para acessar arquivos do lote.", 403);
  }
  const { id } = await context.params;
  const url = new URL(request.url);
  const tipo = url.searchParams.get("tipo");
  const nome = url.searchParams.get("nome");
  if ((tipo !== "original" && tipo !== "preview") || !nome || !safePreviewFileName(nome)) {
    return apiError("invalid_param", "Parâmetros inválidos.", 400);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const lote = await db.query.adImportLotes.findFirst({ where: eq(adImportLotes.id, id) });
  if (!lote) return apiError("not_found", "Lote não encontrado.", 404);

  const filePath = path.join(privateLoteDir(id), tipo, nome);
  try {
    await stat(filePath);
    const bytes = await readFile(filePath);
    const ext = path.extname(nome).toLowerCase();
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return apiError("not_found", "Arquivo não encontrado.", 404);
  }
}

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { fiscalEmissions, fiscalShares } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { grantValido } from "@/lib/comercial/janela2/fiscal-portal";

/**
 * PORTAL MÓDULO FISCAL (0039, DEV) — ARQUIVOS PRIVADOS (XML/PDF).
 * Acesso: administrador (canManageTaxonomy) OU titular de
 * compartilhamento ATIVO (contador autorizado, não revogado/não
 * expirado). Nenhuma URL pública; cache privado; sem listagem.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ emissionId: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const { emissionId } = await context.params;
  const url = new URL(request.url);
  const tipo = url.searchParams.get("tipo");
  if (tipo !== "xml" && tipo !== "pdf") {
    return apiError("invalid_param", "tipo deve ser xml ou pdf.", 400);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const emission = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
  if (!emission) return apiError("not_found", "Emissão não encontrada.", 404);

  // Autorização por objeto: admin OU compartilhamento ativo do usuário.
  let autorizado = canManageTaxonomy(session.role);
  if (!autorizado) {
    const share = await db.query.fiscalShares.findFirst({
      where: and(
        eq(fiscalShares.emissionId, emissionId),
        eq(fiscalShares.recipientUserId, session.userId),
        isNull(fiscalShares.revokedAt)
      ),
    });
    if (share) {
      const g = grantValido({ validUntil: share.validUntil, revokedAt: share.revokedAt }, new Date());
      autorizado = g.ok;
    }
  }
  if (!autorizado) {
    return apiError("forbidden", "Sem autorização para este documento fiscal.", 403);
  }

  const baseDir = emission.storageRef && emission.storageRef.startsWith("uploads/")
    ? emission.storageRef
    : `uploads/fiscal/privados/${emissionId}`;
  const dir = path.join(process.cwd(), baseDir);
  try {
    const files = (await readdir(dir)).filter((f) => f.endsWith(`.${tipo}`));
    if (files.length === 0) return apiError("not_found", "Arquivo não encontrado.", 404);
    const bytes = await readFile(path.join(dir, files[0]));
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": tipo === "xml" ? "application/xml; charset=utf-8" : "application/pdf",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return apiError("not_found", "Arquivo não encontrado.", 404);
  }
}

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { importItems } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { processEditorialInput } from "@/lib/noticias-ai/pipeline";

/**
 * POST /api/v1/admin/noticias-ai/retry/{itemId} — retry individual de
 * item de lote com erro (seção 22: falha isolada, TENTAR NOVAMENTE só
 * para o item).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const { itemId } = await params;
  const item = await db.query.importItems.findFirst({ where: eq(importItems.id, itemId) });
  if (!item) return apiError("not_found", "Item não encontrado.", 404);

  // Máximo 3 tentativas (seção 60 — retry controlado, sem loop infinito)
  if (item.retries >= 3) {
    return adminRedirect(
      `/redacao/noticias-ai?erro=${encodeURIComponent("Item atingiu o limite de tentativas (3).")}`
    );
  }

  await db
    .update(importItems)
    .set({ status: "processando", retries: item.retries + 1 })
    .where(eq(importItems.id, itemId));

  const result = await processEditorialInput({
    input: item.input,
    actorId: session.userId,
  });

  await db
    .update(importItems)
    .set({
      status: result.status === "erro" ? "erro" : "auditada",
      queueItemId: result.queueItemId ?? null,
      error: result.errors?.map((e) => e.message).join(" ") ?? null,
    })
    .where(eq(importItems.id, itemId));

  return adminRedirect(
    result.status === "erro"
      ? `/redacao/noticias-ai?erro=${encodeURIComponent("Tentativa falhou: " + (result.errors?.[0]?.message ?? "erro desconhecido"))}`
      : result.queueItemId
        ? `/redacao/fila/${result.queueItemId}`
        : `/redacao/noticias-ai?ok=${encodeURIComponent("Item processado com sucesso.")}`
  );
}

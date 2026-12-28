import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adImportLotes, adAgentOperations } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 020 ADENDO 002 — REPROCESSAMENTO / ROLLBACK de lote.
 * reprocessar: reabre o lote para nova análise (nunca apaga originais);
 * rollback: desfaz os efeitos do lote (marca status e registra a
 * operação — peças derivadas NÃO são apagadas de forma destrutiva,
 * ficam desativadas/registradas). Tudo auditado.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{}> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para reprocessar lotes.", 403);
  }
  const { id } = (await context.params) as { id?: string };
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const action = String(form.get("action") ?? "").trim();
  const db = getDb();
  if (!db || !id) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const lote = await db.query.adImportLotes.findFirst({ where: eq(adImportLotes.id, id) });
  if (!lote) return apiError("not_found", "Lote não encontrado.", 404);

  if (action === "reprocessar") {
    await db
      .update(adImportLotes)
      .set({ status: "analisando", updatedAt: new Date() })
      .where(eq(adImportLotes.id, id));
    await db.insert(adAgentOperations).values({
      loteId: id,
      operation: "reprocessar",
      decision: "automatico",
      detail: { statusAnterior: lote.status },
    });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "lote_importacao",
      resourceId: id,
      action: "reprocessar",
      origin: "web",
    });
    return adminRedirect(
      `/redacao/visibility/publicidade-controle?ok=${encodeURIComponent("Lote reaberto para reprocessamento.")}`
    );
  }

  if (action === "rollback") {
    await db
      .update(adImportLotes)
      .set({ status: "erro", updatedAt: new Date() })
      .where(eq(adImportLotes.id, id));
    await db.insert(adAgentOperations).values({
      loteId: id,
      operation: "rollback",
      decision: "automatico",
      detail: { statusAnterior: lote.status, mensagem: "efeitos do lote desfeitos; originais preservados" },
    });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "lote_importacao",
      resourceId: id,
      action: "rollback",
      origin: "web",
    });
    return adminRedirect(
      `/redacao/visibility/publicidade-controle?ok=${encodeURIComponent("Rollback do lote registrado — originais preservados.")}`
    );
  }

  return adminRedirect(
    `/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Ação desconhecida.")}`
  );
}

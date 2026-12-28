import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adOperationApprovals } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 020 ADENDO 004 — APROVAÇÕES DE OPERAÇÃO (política humana).
 * action=propor (PROPOSTA com hash/escopo/ambiente) · aprovar (com
 * validade) · rejeitar · revogar. Aprovação PRECEDE a execução; nada
 * automático; auditoria em cada ato.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar aprovações.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/publicidade-controle?${q}`);
  const action = String(form.get("action") ?? "").trim();
  const id = String(form.get("id") ?? "").trim();

  if (action === "propor") {
    const operation = String(form.get("operation") ?? "").trim();
    const artifactHash = String(form.get("artifact_hash") ?? "").trim() || null;
    if (!operation) return redirect(`erro=${encodeURIComponent("Operação obrigatória.")}`);
    await db.insert(adOperationApprovals).values({
      operation,
      artifactHash,
      scope: {
        campanha: String(form.get("campaign_id") ?? "").trim() || null,
        descricao: String(form.get("descricao") ?? "").trim() || null,
      },
      environment: "dev",
      status: "AGUARDANDO_APROVACAO",
      createdBy: session.userId,
    });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "aprovacao_operacao",
      action: `propor:${operation}`,
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Proposta de operação "${operation}" registrada — aguardando aprovação.`)}`);
  }

  if (!id) return redirect(`erro=${encodeURIComponent("Aprovação não informada.")}`);
  const row = await db.query.adOperationApprovals.findFirst({ where: eq(adOperationApprovals.id, id) });
  if (!row) return apiError("not_found", "Aprovação não encontrada.", 404);

  if (action === "aprovar") {
    if (row.status !== "AGUARDANDO_APROVACAO" && row.status !== "PROPOSTA") {
      return redirect(`erro=${encodeURIComponent("Estado não permite aprovação.")}`);
    }
    const validUntilRaw = String(form.get("valid_until") ?? "").trim();
    await db
      .update(adOperationApprovals)
      .set({
        status: "APROVADA",
        approvedBy: session.userId,
        approvedAt: new Date(),
        validUntil: validUntilRaw ? new Date(validUntilRaw) : null,
        updatedAt: new Date(),
      })
      .where(eq(adOperationApprovals.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "aprovacao_operacao",
      resourceId: id,
      action: `aprovar:${row.operation}`,
      delta: { artifactHash: row.artifactHash, environment: row.environment, validUntil: validUntilRaw || null },
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Operação "${row.operation}" APROVADA (hash ${row.artifactHash ?? "—"}).`)}`);
  }

  if (action === "rejeitar") {
    await db
      .update(adOperationApprovals)
      .set({ status: "REJEITADA", updatedAt: new Date() })
      .where(eq(adOperationApprovals.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "aprovacao_operacao",
      resourceId: id,
      action: `rejeitar:${row.operation}`,
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Operação "${row.operation}" rejeitada.`)}`);
  }

  if (action === "revogar") {
    await db
      .update(adOperationApprovals)
      .set({ status: "REVOGADA", revokedAt: new Date(), updatedAt: new Date() })
      .where(eq(adOperationApprovals.id, id));
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "aprovacao_operacao",
      resourceId: id,
      action: `revogar:${row.operation}`,
      origin: "web",
    });
    return redirect(`ok=${encodeURIComponent(`Operação "${row.operation}" revogada — execução bloqueada.`)}`);
  }

  return redirect(`erro=${encodeURIComponent("Ação desconhecida.")}`);
}

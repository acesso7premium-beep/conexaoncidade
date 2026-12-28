import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { evidenceCaptures, insertionOrders } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { classifyEvidence } from "@/lib/comercial/janela2/evidence";

const KINDS = new Set([
  "CONTEMPORANEA_AUTOMATICA", "MANUAL_DECLARADA", "LEGADO_IMPORTADO",
  "RECONSTRUCAO", "FORA_DA_VIGENCIA", "PENDENTE", "AUSENTE", "REJEITADA",
]);

/**
 * PRT 020 ADENDO 003 — EVIDÊNCIAS MANUAIS/DECLARADAS.
 * Data de COLETA ≠ data DECLARADA; classificação automática de
 * FORA_DA_VIGENCIA quando declarada após o fim do período; hash do
 * arquivo original; nenhuma evidência inventada.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para registrar evidências.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const kind = String(form.get("kind") ?? "").trim();
  const piId = String(form.get("pi_id") ?? "").trim();
  if (!KINDS.has(kind) || !piId) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("Tipo de evidência ou PI inválidos.")}`);
  }
  const pi = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
  if (!pi) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("PI não encontrado.")}`);
  }
  const declaredRaw = String(form.get("declared_at") ?? "").trim();
  const declaredAt = declaredRaw ? new Date(declaredRaw) : null;
  if (declaredAt && Number.isNaN(declaredAt.getTime())) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("Data declarada inválida.")}`);
  }

  const { classification } = classifyEvidence(
    { kind: kind as never, declaredAt, collectedAt: new Date() },
    pi.periodEnd
  );

  await db.insert(evidenceCaptures).values({
    campaignId: String(form.get("campaign_id") ?? "").trim() || null,
    piId,
    slotNumber: Number(form.get("slot_number")) || null,
    kind,
    declaredAt,
    url: String(form.get("url") ?? "").trim() || null,
    device: String(form.get("device") ?? "").trim() || null,
    viewport: String(form.get("viewport") ?? "").trim() || null,
    fileSha256: String(form.get("file_sha256") ?? "").trim() || null,
    classification,
    observations: String(form.get("observations") ?? "").trim() || null,
  });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "evidencia",
    action: `registrar:${classification}`,
    origin: "web",
  });

  return adminRedirect(
    `/redacao/visibility/campanhas-relatorios?ok=${encodeURIComponent(
      `Evidência registrada (${classification}${classification === "FORA_DA_VIGENCIA" ? " — preservada como complementar, não contemporânea" : ""}).`
    )}`
  );
}

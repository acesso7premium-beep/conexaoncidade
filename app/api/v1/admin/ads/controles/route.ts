import { and, eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adDisplayControls } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

const SCOPES = new Set(["global", "pagina", "campanha", "espaco", "dispositivo", "municipio", "miniportal"]);

/**
 * PRT 020 ADENDO 001 — UPSERT de controle de exibição (por escopo, com
 * comercial×histórico independentes e agendamento opcional). Auditoria
 * em TODA alteração. Ausência de controle = comportamento atual.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para controlar publicidade.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const scope = String(form.get("scope") ?? "").trim();
  const targetKey = String(form.get("target_key") ?? "").trim();
  const kind = String(form.get("kind") ?? "comercial").trim() === "historico" ? "historico" : "comercial";
  const enabled = String(form.get("enabled") ?? "true") === "true";
  const validFromRaw = String(form.get("valid_from") ?? "").trim();
  const validToRaw = String(form.get("valid_to") ?? "").trim();
  const validFrom = validFromRaw ? new Date(validFromRaw) : null;
  const validTo = validToRaw ? new Date(validToRaw) : null;

  if (!SCOPES.has(scope) || (scope !== "global" && !targetKey)) {
    return adminRedirect(`/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Escopo/alvo inválido.")}`);
  }
  if ((validFrom && Number.isNaN(validFrom.getTime())) || (validTo && Number.isNaN(validTo.getTime()))) {
    return adminRedirect(`/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Data de agendamento inválida.")}`);
  }

  await db
    .insert(adDisplayControls)
    .values({
      scope,
      targetKey,
      kind,
      enabled,
      validFrom,
      validTo,
      createdBy: session.userId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [adDisplayControls.scope, adDisplayControls.targetKey, adDisplayControls.kind],
      set: {
        enabled,
        validFrom,
        validTo,
        updatedAt: new Date(),
      },
    });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "controle_publicidade",
    action: `upsert:${scope}:${targetKey || "*"}:${kind}`,
    delta: { enabled, validFrom: validFrom?.toISOString() ?? null, validTo: validTo?.toISOString() ?? null },
    origin: "web",
  });

  return adminRedirect(
    `/redacao/visibility/publicidade-controle?ok=${encodeURIComponent(
      `Controle ${scope}/${targetKey || "global"} (${kind}) ${enabled ? "ativado" : "desativado"}.`
    )}`
  );
}

/** GET auxiliar usado pelo painel (lista controles ativos). */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.adDisplayControls.findMany({
    orderBy: [adDisplayControls.scope, adDisplayControls.targetKey, adDisplayControls.kind],
    limit: 300,
  });
  return Response.json({
    controles: rows.map((r) => ({
      scope: r.scope,
      targetKey: r.targetKey,
      kind: r.kind,
      enabled: r.enabled,
      validFrom: r.validFrom,
      validTo: r.validTo,
      updatedAt: r.updatedAt,
    })),
  });
}

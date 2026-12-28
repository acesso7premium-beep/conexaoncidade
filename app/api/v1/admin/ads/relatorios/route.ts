import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { reportDrafts, insertionOrders } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { billingDraft } from "@/lib/comercial/janela2/fiscal";

const KINDS = new Set(["comprovante", "analytics", "desempenho", "dossie"]);
const MODES = new Set(["automatico", "manual", "hibrido"]);

function redirect(q: string) {
  return adminRedirect(`/redacao/visibility/campanhas-relatorios?${q}`);
}

/**
 * PRT 020 ADENDO 003 — RASCUNHOS DE RELATÓRIOS (comprovante/analytics/
 * desempenho/dossiê). Congelamento após aprovação; revisões criam NOVA
 * versão; dados brutos nunca apagados; campos ausentes = indisponível.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para criar relatórios.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const kind = String(form.get("kind") ?? "").trim();
  const mode = String(form.get("mode") ?? "manual").trim();
  const piId = String(form.get("pi_id") ?? "").trim();
  if (!KINDS.has(kind) || !MODES.has(mode) || !piId) {
    return redirect(`erro=${encodeURIComponent("Tipo, modo ou PI inválidos.")}`);
  }
  const pi = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
  if (!pi) return redirect(`erro=${encodeURIComponent("PI não encontrado.")}`);

  // dados do rascunho: métricas manuais + minuta de faturamento (quando houver)
  const metricas: Record<string, unknown> = {};
  for (const key of ["usuarios", "visualizacoes", "sessoes", "novos_usuarios", "entradas", "taxa_rejeicao", "tempo_medio"]) {
    const v = String(form.get(`metrica_${key}`) ?? "").trim();
    if (v) metricas[key] = v;
  }
  const draft = billingDraft(
    {
      id: pi.id, piNumber: pi.piNumber, campaignName: pi.campaignName,
      advertiserName: pi.advertiserName, agencyName: pi.agencyName,
      periodStart: pi.periodStart, periodEnd: pi.periodEnd,
      grossCents: pi.grossCents, commissionCents: pi.commissionCents,
      netContractCents: pi.netContractCents, dueDate: pi.dueDate,
    },
    null
  );

  await db.insert(reportDrafts).values({
    campaignId: String(form.get("campaign_id") ?? "").trim() || null,
    piId,
    kind,
    mode,
    title: String(form.get("title") ?? "").trim() || `${kind} — PI ${pi.piNumber}`,
    data: {
      metricas,
      minutaFaturamento: draft.lines,
      observacoes: String(form.get("observacoes") ?? "").trim() || null,
    },
    createdBy: session.userId,
  });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "relatorio",
    action: `rascunho:${kind}:${mode}`,
    origin: "web",
  });

  return redirect(`ok=${encodeURIComponent(`Rascunho de ${kind} criado (modo ${mode}).`)}`);
}

/** Congelar rascunho (aprovação) — cria estado imutável; revisão = novo registro. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{}> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para aprovar relatórios.", 403);
  }
  const { id } = (await context.params) as { id?: string };
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db || !id) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const draft = await db.query.reportDrafts.findFirst({ where: eq(reportDrafts.id, id) });
  if (!draft) return apiError("not_found", "Rascunho não encontrado.", 404);
  if (draft.frozen) return redirect(`erro=${encodeURIComponent("Rascunho já congelado — revisões criam nova versão, não alteram o emitido.")}`);

  await db
    .update(reportDrafts)
    .set({ frozen: true, frozenAt: new Date(), updatedAt: new Date() })
    .where(eq(reportDrafts.id, id));
  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "relatorio",
    resourceId: id,
    action: "congelar",
    origin: "web",
  });
  return redirect(`ok=${encodeURIComponent("Relatório congelado (versão imutável).")}`);
}

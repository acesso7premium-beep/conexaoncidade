import { desc, eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { insertionOrders } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 020 ADENDO 003 — CADASTRO MANUAL DE PEDIDO DE INSERÇÃO (PI).
 * PI como STRING (preserva 269.17); valores em centavos; PDF original
 * guardado por hash (nunca alterado); duplicidade impedida por
 * pi_number+revision; nada é anunciado/faturado a partir daqui.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para cadastrar PI.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const piNumber = String(form.get("pi_number") ?? "").trim();
  const campaignName = String(form.get("campaign_name") ?? "").trim();
  if (!piNumber || !campaignName) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("Número do PI e campanha são obrigatórios.")}`);
  }
  const cents = (v: string): number | null => {
    const t = v.trim().replace(/[^\d,.-]/g, "");
    if (!t) return null;
    const n = Number(t.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  };
  const dt = (v: string): Date | null => {
    const t = v.trim();
    if (!t) return null;
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const revision = String(form.get("revision") ?? "").trim() || null;
  const existing = await db.query.insertionOrders.findFirst({
    where: (t, { and, eq: e, isNull }) =>
      and(e(t.piNumber, piNumber), revision === null ? isNull(t.revision) : e(t.revision, revision)),
  });
  if (existing) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent(`PI ${piNumber}${revision ? ` rev. ${revision}` : ""} já cadastrado — corrigir a revisão existente, nunca sobrescrever.`)}`);
  }

  await db.insert(insertionOrders).values({
    piNumber,
    revision,
    campaignName,
    advertiserName: String(form.get("advertiser_name") ?? "").trim() || null,
    agencyName: String(form.get("agency_name") ?? "").trim() || null,
    vehicleName: String(form.get("vehicle_name") ?? "").trim() || null,
    contractRef: String(form.get("contract_ref") ?? "").trim() || null,
    periodStart: dt(String(form.get("period_start") ?? "")),
    periodEnd: dt(String(form.get("period_end") ?? "")),
    competencia: String(form.get("competencia") ?? "").trim() || null,
    dueDate: dt(String(form.get("due_date") ?? "")),
    grossCents: cents(String(form.get("gross_cents") ?? "")),
    commissionCents: cents(String(form.get("commission_cents") ?? "")),
    netContractCents: cents(String(form.get("net_contract_cents") ?? "")),
    observations: String(form.get("observations") ?? "").trim() || null,
    docSha256: String(form.get("doc_sha256") ?? "").trim() || null,
    status: "rascunho",
    createdBy: session.userId,
  });

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "pi",
    action: `cadastrar:${piNumber}`,
    origin: "web",
  });

  return adminRedirect(`/redacao/visibility/campanhas-relatorios?ok=${encodeURIComponent(`PI ${piNumber} cadastrado (rascunho).`)}`);
}

/** Lista de PIs (painel). */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.insertionOrders.findMany({
    orderBy: [desc(insertionOrders.createdAt)],
    limit: 100,
  });
  return Response.json({ pis: rows });
}

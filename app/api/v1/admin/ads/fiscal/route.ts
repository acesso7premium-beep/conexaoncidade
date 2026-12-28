import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { fiscalDocuments, documentaryChecks, insertionOrders } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { checkPiAgainstFiscal } from "@/lib/comercial/janela2/fiscal";

/**
 * PRT 020 ADENDO 003 — NOTA FISCAL ORIGINAL + CONFERÊNCIA.
 * Registra a NF com hash do original (imutável) e roda a conferência
 * PI×NF (REF-01/04/05), gravando as divergências como
 * documentary_checks PENDENTES — dados originais sempre preservados,
 * nada corrigido automaticamente, nenhuma emissão/cobrança real.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para registrar NF.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const piId = String(form.get("pi_id") ?? "").trim();
  const number = String(form.get("number") ?? "").trim();
  if (!piId || !number) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("PI e número da NF são obrigatórios.")}`);
  }
  const pi = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
  if (!pi) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("PI não encontrado.")}`);
  }
  const cents = (v: string): number | null => {
    const t = v.trim().replace(/[^\d,.-]/g, "");
    if (!t) return null;
    const n = Number(t.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  };

  const [nf] = await db
    .insert(fiscalDocuments)
    .values({
      piId,
      number,
      competencia: String(form.get("competencia") ?? "").trim() || null,
      issuedAt: String(form.get("issued_at") ?? "").trim() ? new Date(String(form.get("issued_at"))) : null,
      providerName: String(form.get("provider_name") ?? "").trim() || null,
      takerName: String(form.get("taker_name") ?? "").trim() || null,
      description: String(form.get("description") ?? "").trim() || null,
      grossCents: cents(String(form.get("gross_cents") ?? "")),
      netFiscalCents: cents(String(form.get("net_fiscal_cents") ?? "")),
      commissionCents: cents(String(form.get("commission_cents") ?? "")),
      docSha256: String(form.get("doc_sha256") ?? "").trim() || null,
    })
    .returning();

  // conferência REF-01/04/05 (dados originais preservados)
  const discrepancies = checkPiAgainstFiscal(
    {
      id: pi.id, piNumber: pi.piNumber, campaignName: pi.campaignName,
      advertiserName: pi.advertiserName, agencyName: pi.agencyName,
      periodStart: pi.periodStart, periodEnd: pi.periodEnd,
      grossCents: pi.grossCents, commissionCents: pi.commissionCents,
      netContractCents: pi.netContractCents, dueDate: pi.dueDate,
    },
    {
      number: nf.number, competencia: nf.competencia, issuedAt: nf.issuedAt,
      description: nf.description, grossCents: nf.grossCents,
      netFiscalCents: nf.netFiscalCents, commissionCents: nf.commissionCents,
    }
  );
  for (const d of discrepancies) {
    await db.insert(documentaryChecks).values({
      piId,
      code: d.code,
      severity: d.severity,
      detail: d.detail as never,
      status: "pendente",
    });
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "fiscal",
    resourceId: nf.id,
    action: `registrar_nf:${number}`,
    delta: { divergencias: discrepancies.map((d) => d.code) },
    origin: "web",
  });

  return adminRedirect(
    `/redacao/visibility/campanhas-relatorios?ok=${encodeURIComponent(
      `NF ${number} registrada. Divergências detectadas: ${discrepancies.map((d) => d.code).join(", ") || "nenhuma"}.`
    )}`
  );
}

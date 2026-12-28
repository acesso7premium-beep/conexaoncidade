import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { advertiserMemberships } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { canTransitionMembership, generateInviteToken, validRole } from "@/lib/comercial/janela2/onboarding";

/**
 * PRT 020 ADENDO 007 — D01: onboarding supervisionado.
 * action=convidar (cria vínculo PENDENTE com token opaco/expiração —
 * NENHUM envio externo) · aprovar (humano; papel do convite) ·
 * rejeitar · revogar. Sem autoelevação; auditoria em cada ato.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar vínculos.", 403);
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

  if (action === "convidar") {
    const advertiserId = String(form.get("advertiser_id") ?? "").trim();
    const userId = String(form.get("user_id") ?? "").trim();
    const role = String(form.get("role") ?? "leitor").trim();
    const days = parseInt(String(form.get("validade_dias") ?? "7"), 10);
    if (!advertiserId || !userId || !validRole(role)) {
      return redirect(`erro=${encodeURIComponent("Anunciante, usuário (Conexão ID) e papel válido são obrigatórios.")}`);
    }
    const exists = await db.query.advertiserMemberships.findFirst({
      where: (t, { and, eq: e }) => and(e(t.advertiserId, advertiserId), e(t.userId, userId)),
    });
    if (exists) return redirect(`erro=${encodeURIComponent("Vínculo já existe para este par anunciante×usuário.")}`);
    const token = generateInviteToken();
    await db.insert(advertiserMemberships).values({
      advertiserId,
      userId,
      role,
      status: "pendente",
      inviteToken: token,
      inviteExpiresAt: new Date(Date.now() + days * 24 * 3600 * 1000),
    });
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "onboarding", action: `convidar:${advertiserId}:${role}`, origin: "web" });
    return redirect(`ok=${encodeURIComponent("Convite criado (pendente). Token disponível para o fluxo aprovado — nenhum envio externo automático.")}`);
  }

  if (!id) return redirect(`erro=${encodeURIComponent("Vínculo não informado.")}`);
  const row = await db.query.advertiserMemberships.findFirst({ where: eq(advertiserMemberships.id, id) });
  if (!row) return apiError("not_found", "Vínculo não encontrado.", 404);

  if (action === "aprovar") {
    if (!canTransitionMembership(row.status as never, "ativa")) {
      return redirect(`erro=${encodeURIComponent("Estado não permite aprovação.")}`);
    }
    await db
      .update(advertiserMemberships)
      .set({ status: "ativa", approvedBy: session.userId, approvedAt: new Date(), updatedAt: new Date() })
      .where(eq(advertiserMemberships.id, id));
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "onboarding", resourceId: id, action: `aprovar:${row.role}`, origin: "web" });
    return redirect(`ok=${encodeURIComponent("Vínculo ATIVADO (aprovação humana registrada).")}`);
  }
  if (action === "rejeitar") {
    if (!canTransitionMembership(row.status as never, "rejeitada")) return redirect(`erro=${encodeURIComponent("Estado não permite rejeição.")}`);
    await db.update(advertiserMemberships).set({ status: "rejeitada", updatedAt: new Date() }).where(eq(advertiserMemberships.id, id));
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "onboarding", resourceId: id, action: "rejeitar", origin: "web" });
    return redirect(`ok=${encodeURIComponent("Vínculo rejeitado.")}`);
  }
  if (action === "revogar") {
    if (!canTransitionMembership(row.status as never, "revogada")) return redirect(`erro=${encodeURIComponent("Estado não permite revogação.")}`);
    await db.update(advertiserMemberships).set({ status: "revogada", updatedAt: new Date() }).where(eq(advertiserMemberships.id, id));
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "onboarding", resourceId: id, action: "revogar", origin: "web" });
    return redirect(`ok=${encodeURIComponent("Vínculo revogado — acesso bloqueado.")}`);
  }
  return redirect(`erro=${encodeURIComponent("Ação desconhecida.")}`);
}

import { and, eq, isNotNull, lte } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adReservations } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 020 C03 — VARREDURA IDEMPOTENTE DE HOLD VENCIDO.
 * UPDATE atômico: apenas linhas status='HOLD' com hold_expires_at <= now
 * transicionam para EXPIRADA — cada uma UMA única vez (idempotente);
 * retry/reexecução não duplica efeito; capacidade liberada exatamente
 * uma vez. Audita a quantidade, não cada linha (minimização).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para expirar reservas.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const now = new Date();
  const result = await db
    .update(adReservations)
    .set({ status: "EXPIRADA", updatedAt: now })
    .where(
      and(
        eq(adReservations.status, "HOLD"),
        isNotNull(adReservations.holdExpiresAt),
        lte(adReservations.holdExpiresAt, now)
      )
    )
    .returning();
  const count = result.length;

  if (count > 0) {
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "reserva",
      action: `expirar_hold:${count}`,
      origin: "web",
    });
  }

  return adminRedirect(
    `/redacao/visibility/comercial?ok=${encodeURIComponent(
      count > 0 ? `${count} HOLD(s) expirado(s).` : "Nenhum HOLD vencido."
    )}`
  );
}

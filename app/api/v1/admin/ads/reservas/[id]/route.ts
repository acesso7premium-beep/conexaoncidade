import { eq } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adReservations } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { canTransition, hasConfirmedConflict } from "@/lib/comercial/service";

/**
 * PRT 019 B08 — transições de reserva com CONFIRMAÇÃO HUMANA obrigatória.
 * Confirmar verifica a capacidade em TRANSAÇÃO (nenhuma outra CONFIRMADA
 * sobreposta no mesmo slot); SOLICITADA/HOLD não bloqueiam.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{}> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar reservas.", 403);
  }
  const { id } = (await context.params) as { id?: string };
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const action = String(form.get("action") ?? "").trim();
  const db = getDb();
  if (!db || !id) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const row = await db.query.adReservations.findFirst({ where: eq(adReservations.id, id) });
  if (!row) return apiError("not_found", "Reserva não encontrada.", 404);

  const target = { em_analise: "EM_ANALISE", confirmar: "CONFIRMADA", rejeitar: "REJEITADA", cancelar: "CANCELADA" }[action];
  if (!target || !canTransition(row.status as import("@/lib/comercial/service").ReservationStatus, target as import("@/lib/comercial/service").ReservationStatus)) {
    return adminRedirect(`/redacao/visibility/comercial?erro=${encodeURIComponent("Transição inválida para esta reserva.")}`);
  }

  try {
    await db.transaction(async (tx) => {
      if (target === "CONFIRMADA") {
        const others = await tx.query.adReservations.findMany({
          where: (t, { ne }) => ne(t.id, id),
        });
        if (
          hasConfirmedConflict(
            others.map((r) => ({ slotId: r.slotId, status: r.status, periodStart: r.periodStart, periodEnd: r.periodEnd })),
            { slotId: row.slotId, periodStart: row.periodStart, periodEnd: row.periodEnd }
          )
        ) {
          throw new Error("CAPACIDADE_OCUPADA");
        }
      }
      await tx
        .update(adReservations)
        .set({ status: target, updatedAt: new Date(), confirmedBy: target === "CONFIRMADA" ? session.userId : row.confirmedBy })
        .where(eq(adReservations.id, id));
    });
  } catch (e) {
    if (e instanceof Error && e.message === "CAPACIDADE_OCUPADA") {
      return adminRedirect(`/redacao/visibility/comercial?erro=${encodeURIComponent("Capacidade ocupada: reserva CONFIRMADA sobreposta no mesmo espaço.")}`);
    }
    throw e;
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "reserva",
    resourceId: id,
    action: `transicao:${target}`,
    origin: "web",
  });

  return adminRedirect(`/redacao/visibility/comercial?ok=${encodeURIComponent(`Reserva ${target}.`)}`);
}

import { NextResponse, type NextRequest } from "next/server";
import { can } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { reschedulePublication } from "@/lib/services/scheduling";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/v1/admin/bridge/schedules/[id] — reagenda
 * { scheduled_at (ISO UTC) }.
 *
 * Autorização: ator assinado + can(portalRole, "agendar") revalidado aqui.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!can(auth.ctx.actorRole, "agendar")) return forbidden();

  const { id } = await params;

  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    body = (parsed ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const scheduledAt = typeof body.scheduled_at === "string" ? body.scheduled_at.trim() : "";
  if (!scheduledAt) {
    return NextResponse.json(
      { ok: false, error: "scheduled_at é obrigatório." },
      { status: 400 }
    );
  }

  const result = await reschedulePublication(auth.ctx, id, scheduledAt);

  if (result.error || !result.schedule) {
    const status =
      result.error === "Banco indisponível." ? 503 : result.error === "Agendamento não encontrado." ? 404 : 400;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }

  return NextResponse.json({ ok: true, schedule: result.schedule });
}

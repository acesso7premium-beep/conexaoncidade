import { NextResponse, type NextRequest } from "next/server";
import { can } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { cancelSchedule } from "@/lib/services/scheduling";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/bridge/schedules/[id]/cancel — cancela agendamento
 * ativo (agendado) e reverte o artigo para "aprovada".
 * Corpo JSON opcional: { reason }.
 *
 * Autorização: ator assinado + can(portalRole, "agendar") revalidado aqui.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!can(auth.ctx.actorRole, "agendar")) return forbidden();

  const { id } = await params;

  let reason: string | undefined;
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object" && "reason" in (parsed as Record<string, unknown>)) {
      const value = (parsed as Record<string, unknown>).reason;
      if (typeof value === "string") reason = value.trim() || undefined;
    }
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const result = await cancelSchedule(auth.ctx, id, reason);

  if (result.error || !result.schedule) {
    const status =
      result.error === "Banco indisponível." ? 503 : result.error === "Agendamento não encontrado." ? 404 : 400;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }

  return NextResponse.json({ ok: true, schedule: result.schedule });
}

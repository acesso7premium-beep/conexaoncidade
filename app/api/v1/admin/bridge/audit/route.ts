import { NextResponse, type NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema/editorial";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/audit — trilha de auditoria REAL (somente
 * leitura). Inclui o e-mail do ator quando o FK ainda existe (onDelete
 * set null — ator removido aparece como null, honesto). ?limit= (máx 200)
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(200, Number.parseInt(searchParams.get("limit") ?? "100", 10) || 100);

  const rows = await db.query.auditLogs.findMany({
    with: { actor: { columns: { email: true, name: true } } },
    orderBy: [desc(auditLogs.createdAt)],
    limit,
  });

  return NextResponse.json({
    ok: true,
    items: rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      actorEmail: r.actor?.email ?? null,
      actorName: r.actor?.name ?? null,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
  });
}

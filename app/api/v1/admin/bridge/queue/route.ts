import { NextResponse, type NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { editorialQueue } from "@/lib/db/schema/editorial";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/queue — fila editorial REAL (estados reais).
 * Sem estados fictícios: retorna os itens como estão no banco.
 * Filtros: ?status=, ?limit=
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") ?? null;
  const limit = Math.min(100, Number.parseInt(searchParams.get("limit") ?? "50", 10) || 50);

  const rows = await db.query.editorialQueue.findMany({
    orderBy: [desc(editorialQueue.createdAt)],
    limit,
  });

  // Filtro por status aplicado sobre o resultado real (enum textual).
  const filtered = status ? rows.filter((r) => r.status === status) : rows;

  return NextResponse.json({
    ok: true,
    items: filtered.map((r) => ({
      id: r.id,
      entryType: r.entryType,
      status: r.status,
      detectedType: r.detectedType ?? null,
      title: r.title ?? null,
      url: r.url ?? null,
      sourceId: r.sourceId ?? null,
      articleId: r.articleId ?? null,
      errors: r.errors ?? null,
      createdAt: new Date(r.createdAt).toISOString(),
      reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
    })),
  });
}

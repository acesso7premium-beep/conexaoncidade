import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { editorialQueue } from "@/lib/db/schema/editorial";
import { can } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";
import type { ArticleInput } from "@/lib/services/article-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/bridge/queue/[id] — ações da fila via ponte.
 * Mesmas 3 ações da rota nativa (NENHUMA transição nova):
 *   ignorar            — qualquer papel administrativo (paridade nativa)
 *   importar_rascunho  — can(criar) (paridade com importRadarItem)
 *   autoaprovar        — can(criar) + política da fonte dentro de
 *                        importAndAutoApprove (nunca aprovação cega)
 *
 * Corpo JSON: { acao: "ignorar" | "importar_rascunho" | "autoaprovar" }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    body = (parsed ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const action = String(body.acao ?? "");
  if (!["ignorar", "importar_rascunho", "autoaprovar"].includes(action)) {
    return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 });
  }

  const item = await db.query.editorialQueue.findFirst({ where: eq(editorialQueue.id, id) });
  if (!item) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  if (action === "ignorar") {
    await db
      .update(editorialQueue)
      .set({
        status: "ignorada",
        reviewedBy: auth.ctx.actorId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(editorialQueue.id, id));
    return NextResponse.json({ ok: true, status: "ignorada" });
  }

  if (!can(auth.ctx.actorRole, "criar")) return forbidden();

  const normalized = item.normalizedInput as Partial<ArticleInput> | null;
  if (!normalized?.title) {
    return NextResponse.json(
      { ok: false, error: "Este item não tem versão normalizada para importar." },
      { status: 422 }
    );
  }

  const result = await importAndAutoApprove({
    sourceId: item.sourceId,
    snapshotId: item.snapshotId,
    normalizedInput: {
      ...normalized,
      slug: normalized.slug ?? undefined,
    } as ArticleInput,
    title: normalized.title,
    url: item.url ?? null,
    audit: item.auditResult as never,
    actor: { actorId: auth.ctx.actorId, actorRole: auth.ctx.actorRole },
  });

  await db
    .update(editorialQueue)
    .set({
      status: result.status,
      articleId: result.articleId ?? null,
      reviewedBy: auth.ctx.actorId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(editorialQueue.id, id));

  if (!result.ok && result.status === "bloqueada") {
    return NextResponse.json(
      { ok: false, status: result.status, reason: result.reason ?? null },
      { status: 422 }
    );
  }
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, status: result.status, reason: result.reason ?? null },
      { status: 400 }
    );
  }
  return NextResponse.json({
    ok: true,
    status: result.status,
    articleId: result.articleId ?? null,
  });
}

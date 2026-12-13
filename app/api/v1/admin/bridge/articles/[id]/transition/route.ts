import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { fidelityGateForPublish } from "@/lib/admin-bridge/fidelity";
import { transitionArticle } from "@/lib/services/article-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/bridge/articles/[id]/transition — transições de
 * workflow via ponte. Reutiliza transitionArticle (canTransition revalida
 * o papel mapeado INTERNAMENTE; nenhuma transição nova é inventada).
 *
 * Portão de fidelidade (manual oficial §11): a ação "publicar" é
 * BLOQUEADA enquanto a data original estiver ausente ou incoerente.
 * `data_publicacao_original` (JSON) é o mecanismo validado para o humano
 * CONFIRMAR e PERSISTIR a data antes da publicação — nunca inventada,
 * nunca retroativa.
 *
 * Corpo JSON: { action: TransitionAction, scheduled_at?, update_note?,
 *               data_publicacao_original? }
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

  const action = typeof body.action === "string" ? body.action : "";
  const VALID_ACTIONS = [
    "enviar_revisao",
    "aprovar",
    "agendar",
    "publicar",
    "atualizar",
    "arquivar",
    "desarquivar",
  ] as const;
  if (!(VALID_ACTIONS as readonly string[]).includes(action)) {
    return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 });
  }

  const article = await db.query.articles.findFirst({ where: eq(articles.id, id) });
  if (!article) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  const confirmedOriginalDate =
    typeof body.data_publicacao_original === "string"
      ? body.data_publicacao_original.trim()
      : null;

  // Portão §11 APENAS para publicar — as demais transições seguem o fluxo nativo.
  if (action === "publicar") {
    const gate = fidelityGateForPublish(
      article.originalPublishedAt,
      confirmedOriginalDate || null
    );
    if (!gate.ok) {
      return NextResponse.json(
        { ok: false, error: "fidelity_gate", message: gate.message },
        { status: 422 }
      );
    }
    // Mecanismo validado: persiste a data confirmada ANTES de publicar.
    if (confirmedOriginalDate && gate.date) {
      await db
        .update(articles)
        .set({ originalPublishedAt: gate.date })
        .where(eq(articles.id, id));
    }
  }

  const result = await transitionArticle(
    { actorId: auth.ctx.actorId, actorRole: auth.ctx.actorRole },
    id,
    action as Parameters<typeof transitionArticle>[2],
    {
      scheduledAt:
        typeof body.scheduled_at === "string" ? body.scheduled_at : null,
      updateNote: typeof body.update_note === "string" ? body.update_note : null,
    }
  );

  if (result.error) {
    const status =
      result.error === "Banco indisponível."
        ? 503
        : result.error === "Notícia não encontrada."
          ? 404
          : 403;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }
  return NextResponse.json({ ok: true, article: result.article });
}

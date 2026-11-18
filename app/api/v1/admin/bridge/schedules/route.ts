import { NextResponse, type NextRequest } from "next/server";
import { can } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import {
  listSchedules,
  schedulePublication,
} from "@/lib/services/scheduling";

export const dynamic = "force-dynamic";

/**
 * GET  /api/v1/admin/bridge/schedules — calendário real de agendamentos
 *       (?status=agendado,publicando&from=&to=&article_id=&page=&limit=).
 * POST /api/v1/admin/bridge/schedules — cria agendamento
 *       { article_id, scheduled_at (ISO UTC), timezone? }.
 *
 * Autorização: ator assinado + can(portalRole, "agendar") revalidado aqui
 * (editor-chefe+ — paridade com a matriz nativa; transitionArticle
 * revalida internamente de novo).
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const result = await listSchedules({
    page: Number.parseInt(searchParams.get("page") ?? "1", 10) || 1,
    limit: Number.parseInt(searchParams.get("limit") ?? "30", 10) || 30,
    status: searchParams.get("status") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    articleId: searchParams.get("article_id") ?? undefined,
  });

  return NextResponse.json({
    ok: true,
    items: result.items.map((s) => ({
      id: s.id,
      articleId: s.articleId,
      article: s.article
        ? {
            id: s.article.id,
            title: s.article.title,
            slug: s.article.slug,
            status: s.article.status,
          }
        : null,
      scheduledAt: s.scheduledAt,
      timezone: s.timezone,
      status: s.status,
      attempts: s.attempts,
      lastError: s.lastError,
      nextRetryAt: s.nextRetryAt,
      executedAt: s.executedAt,
      outcomeNote: s.outcomeNote,
      createdByName: s.createdByName,
      updatedByName: s.updatedByName,
      createdAt: s.createdAt,
    })),
    total: result.total,
    page: result.page,
    pages: result.pages,
  });
}

export async function POST(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!can(auth.ctx.actorRole, "agendar")) return forbidden();

  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    body = (parsed ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const articleId = typeof body.article_id === "string" ? body.article_id.trim() : "";
  const scheduledAt = typeof body.scheduled_at === "string" ? body.scheduled_at.trim() : "";
  if (!articleId || !scheduledAt) {
    return NextResponse.json(
      { ok: false, error: "article_id e scheduled_at são obrigatórios." },
      { status: 400 }
    );
  }

  const result = await schedulePublication(auth.ctx, {
    articleId,
    scheduledAt,
    timezone: typeof body.timezone === "string" ? body.timezone : undefined,
  });

  if (result.error || !result.schedule) {
    const status =
      result.error === "Banco indisponível." ? 503 : result.error === "Notícia não encontrada." ? 404 : 400;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }

  return NextResponse.json(
    { ok: true, schedule: result.schedule },
    { status: 201 }
  );
}

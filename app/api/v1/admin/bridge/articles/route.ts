import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { can } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { editorialHourIso } from "@/lib/admin-bridge/editorial-hour";
import { createArticle, listArticlesAdmin, slugify } from "@/lib/services/article-service";
import { articleInputFromForm } from "@/lib/services/article-form";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/articles — listagem real de notícias
 * (reutiliza listArticlesAdmin; filtros status/q/página).
 *
 * POST /api/v1/admin/bridge/articles — criação manual (form-data com os
 * MESMOS campos do formulário nativo + `data_publicacao_original`
 * opcional, confirmada pelo operador → articles.original_published_at).
 *
 * Autorização: ator assinado + can(portalRole, "criar") revalidado aqui.
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const result = await listArticlesAdmin({
    page: Number.parseInt(searchParams.get("page") ?? "1", 10) || 1,
    limit: Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20,
    status: searchParams.get("status") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });

  return NextResponse.json({
    ok: true,
    items: result.items.map((a) => ({
      ...a,
      /** Hora editorial calculada (fonte + 12 min) — NUNCA inventada. */
      editorialHour: editorialHourIso(a.originalPublishedAt),
    })),
    total: result.total,
    page: result.page,
    pages: result.pages,
  });
}

export async function POST(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!can(auth.ctx.actorRole, "criar")) return forbidden();

  const form = await request.formData();
  const input = articleInputFromForm(form);
  if (!input.slug) input.slug = slugify(input.title);

  // Data original confirmada pelo operador (mecanismo validado — manual §5.2).
  const originalDate = String(form.get("data_publicacao_original") ?? "").trim();
  if (originalDate) {
    input.originalPublishedAt = originalDate;
  }

  const result = await createArticle(auth.ctx, input);
  if (result.errors || !result.article) {
    return NextResponse.json({ ok: false, errors: result.errors }, { status: 400 });
  }

  // createArticle devolve apenas {id, slug} — busca a linha completa para a
  // resposta administrativa (status, datas e hora editorial calculada).
  const db = getDb();
  const article = db
    ? await db.query.articles.findFirst({ where: eq(articles.id, result.article.id) })
    : null;
  if (!article) {
    return NextResponse.json(
      { ok: false, error: "Notícia criada, mas a leitura de confirmação falhou." },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      article: {
        ...article,
        /** Hora editorial calculada (fonte + 12 min) — NUNCA inventada. */
        editorialHour: editorialHourIso(article.originalPublishedAt),
      },
    },
    { status: 201 }
  );
}

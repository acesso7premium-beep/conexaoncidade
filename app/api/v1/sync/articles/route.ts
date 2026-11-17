import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { createHash, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { categories, cities } from "@/lib/db/schema/taxonomy";
import { sanitizeEditorialHtml } from "@/lib/editorial/sanitize";
import { slugify, writeVersion } from "@/lib/services/article-service";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { computeSeoPatch } from "@/lib/seo/optimizer";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_ACTIONS = new Set(["publish", "update", "unpublish"]);

/** Comparação em tempo constante — o segredo nunca aparece em logs. */
function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * POST /api/v1/sync/articles — SINCRONIZAÇÃO PortalBSF → portal-novo
 * (Conexão News FASE 2, GATE 2C/2D/2E).
 *
 * - Autenticação: X-Service-Key serviço-a-serviço (segredo só no .env).
 * - Idempotência: upsert por (source_system, source_article_id) com
 *   índice único — reenvio nunca duplica.
 * - Auditoria: writeVersion (article_versions) com origem "sync_portalbsf".
 * - NÃO dispara distribuição social (fluxo editorial humano decide).
 * - Valida origem, payload e slug; sem acesso anônimo.
 */
export async function POST(request: NextRequest) {
  const key = request.headers.get("x-service-key") ?? "";
  const expected = process.env.CONEXAO_ID_SERVICE_KEY ?? "";
  if (!expected || !safeEqual(key, expected)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  const data = (body ?? {}) as Record<string, unknown>;

  const sourceSystem = typeof data.source_system === "string" ? data.source_system : "";
  const sourceArticleId = typeof data.source_article_id === "string" ? data.source_article_id : "";
  const action = typeof data.action === "string" ? data.action : "";
  const art = (data.article ?? {}) as Record<string, unknown>;

  if (sourceSystem !== "portalbsf" || !sourceArticleId || sourceArticleId.length > 200) {
    return NextResponse.json({ ok: false, error: "invalid_source" }, { status: 400 });
  }
  if (!VALID_ACTIONS.has(action)) {
    return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 });
  }

  const title = typeof art.title === "string" ? art.title.trim() : "";
  const slug = str(art.slug) ?? slugify(title);
  if (!title || !SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ ok: false, error: "invalid_payload", detail: "titulo ou slug inválidos" }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });

  const actor = await getSystemActor();

  // Categoria: reutiliza por slug; cria somente se ausente (aditivo).
  let categoryId: string | null = null;
  const categorySlug = str(art.category_slug);
  const categoryName = str(art.category_name);
  if (categorySlug) {
    const existing = await db.query.categories.findFirst({ where: eq(categories.slug, categorySlug) });
    if (existing) {
      categoryId = existing.id;
    } else if (categoryName) {
      const created = await db
        .insert(categories)
        .values({ slug: categorySlug, name: categoryName })
        .onConflictDoNothing()
        .returning({ id: categories.id });
      categoryId = created[0]?.id ?? null;
    }
  }

  let cityId: string | null = null;
  const citySlug = str(art.city_slug);
  if (citySlug) {
    const existing = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
    if (existing) cityId = existing.id;
  }

  const publishedAtValue = str(art.published_at) ? new Date(art.published_at as string) : null;
  const breaking = art.breaking === true;

  const patch = {
    title,
    slug,
    chapeu: str(art.chapeu),
    subtitle: str(art.subtitle),
    content: sanitizeEditorialHtml(typeof art.content === "string" ? art.content : ""),
    summaryPoints: Array.isArray(art.summary_points)
      ? (art.summary_points as string[]).filter((p) => typeof p === "string" && p.trim()).slice(0, 5)
      : null,
    fonte: str(art.source_name),
    originalUrl: str(art.source_url),
    imageHero: str(art.image_url),
    imageAlt: str(art.image_alt),
    seoMetaTitle: str(art.seo_title),
    seoMetaDescription: str(art.seo_description),
    destaque: breaking ? ("urgent" as const) : ("none" as const),
    categoryId,
    cityId,
    originalPublishedAt: publishedAtValue,
    updatedBy: actor.actorId,
  };

  // PRT 023 §4 — padrões SEO determinísticos no fluxo de importação.
  // Só preenche campos vazios com texto real da própria matéria;
  // FAIL-OPEN: falha aqui nunca bloqueia a sincronização.
  try {
    const seo = computeSeoPatch({
      title,
      subtitle: patch.subtitle,
      summaryPoints: patch.summaryPoints,
      content: patch.content,
      seoMetaTitle: patch.seoMetaTitle,
      seoMetaDescription: patch.seoMetaDescription,
      imageAlt: patch.imageAlt,
      imageHero: patch.imageHero,
    });
    if (seo) {
      patch.seoMetaTitle = patch.seoMetaTitle || seo.seoMetaTitle || null;
      patch.seoMetaDescription = patch.seoMetaDescription || seo.seoMetaDescription || null;
      patch.imageAlt = patch.imageAlt || seo.imageAlt || null;
      patch.summaryPoints =
        patch.summaryPoints && patch.summaryPoints.length > 0
          ? patch.summaryPoints
          : (seo.summaryPoints ?? null);
    }
  } catch {
    // fail-open: a matéria é publicada sem os padrões SEO.
  }

  const existing = await db.query.articles.findFirst({
    where: and(eq(articles.sourceSystem, sourceSystem), eq(articles.sourceArticleId, sourceArticleId)),
  });

  // Colisão de slug com OUTRO artigo (não-sincronizado) → erro honesto.
  const slugOwner = await db.query.articles.findFirst({ where: eq(articles.slug, slug) });
  if (slugOwner && slugOwner.id !== existing?.id) {
    return NextResponse.json({ ok: false, error: "slug_conflict", detail: slug }, { status: 409 });
  }

  const nextStatus = action === "unpublish" ? ("arquivada" as const) : ("publicada" as const);

  let id: string;
  let resultAction: string;
  if (existing) {
    id = existing.id;
    await db
      .update(articles)
      .set({
        ...patch,
        status: nextStatus,
        ...(action !== "unpublish" && !existing.publishedAt
          ? { publishedAt: publishedAtValue ?? new Date() }
          : {}),
      })
      .where(eq(articles.id, id));
    await writeVersion(db, id, actor.actorId, title, patch.content, {
      status: nextStatus,
      acao: action === "unpublish" ? "despublicar" : "atualizar",
      origem: "sync_portalbsf",
      source_article_id: sourceArticleId,
    });
    resultAction = action === "unpublish" ? "unpublished" : "updated";
  } else {
    const row = await db
      .insert(articles)
      .values({
        ...patch,
        status: nextStatus,
        publishedAt: action === "unpublish" ? null : (publishedAtValue ?? new Date()),
        sourceSystem,
        sourceArticleId,
        createdBy: actor.actorId,
        generateWebStory: false,
      })
      .returning({ id: articles.id });
    id = row[0].id;
    await writeVersion(db, id, actor.actorId, title, patch.content, {
      status: nextStatus,
      acao: "criar",
      origem: "sync_portalbsf",
      source_article_id: sourceArticleId,
    });
    resultAction = action === "unpublish" ? "unpublished" : "created";
  }

  // HOME-02: publicacao via sync revalida a Home imediatamente
  if (nextStatus === "publicada") {
    revalidatePath("/");
  }
  return NextResponse.json({ ok: true, action: resultAction, id, slug });
}

import { and, desc, eq, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, articleUpdates, articleVersions, auditLogs } from "@/lib/db/schema/editorial";
import { articleTags, tags } from "@/lib/db/schema/taxonomy";
import { sanitizeEditorialHtml } from "@/lib/editorial/sanitize";
import { can, canTransition, type ArticleStatus } from "@/lib/auth/permissions";
import { toArticleLite } from "@/lib/data/mappers";
import { computeSeoPatch, type SeoPatch } from "@/lib/seo/optimizer";

/**
 * SERVIÇO EDITORIAL — fonte única de escrita de artigos (Fase 8).
 * Usado pelo CMS (API /api/v1/admin/*) e, futuramente, pelo importador
 * JSON (Fase 17). Toda escrita gera versão, auditoria e sanitização.
 */

export interface ArticleInput {
  title: string;
  slug: string;
  chapeu?: string | null;
  subtitle?: string | null;
  content: string;
  summaryPoints?: string[] | null;
  serviceInfo?: Record<string, string> | null;
  fonte?: string | null;
  originalUrl?: string | null;
  imageHero?: string | null;
  imageOg?: string | null;
  imageCard?: string | null;
  imageAlt?: string | null;
  imageCredit?: string | null;
  seoMetaTitle?: string | null;
  seoMetaDescription?: string | null;
  destaque?: "none" | "home" | "featured" | "urgent";
  generateWebStory?: boolean;
  categoryId?: string | null;
  cityId?: string | null;
  authorId?: string | null;
  topicId?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  tagNames?: string[];
  /** Data editorial original da fonte (seção 32) — nunca a data técnica. */
  originalPublishedAt?: string | null;
  galleryImages?: { url: string; alt?: string | null; credit?: string | null }[] | null;
  /** Natureza editorial (MÓDULO B) — definida no gate de importação. */
  nature?: "noticia_jornalistica" | "publicacao_administrativa" | "oportunidade" | "revisao_editorial" | null;
  /** Motivo da classificação (registro para correção manual). */
  natureReason?: string | null;
}

export type ServiceError = { field: string; message: string };

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function validateArticleInput(input: ArticleInput): ServiceError[] {
  const errors: ServiceError[] = [];
  if (!input.title?.trim()) errors.push({ field: "title", message: "Título é obrigatório." });
  if (!input.slug || !SLUG_PATTERN.test(input.slug)) {
    errors.push({
      field: "slug",
      message: "Slug inválido — apenas minúsculas, números e hífens.",
    });
  }
  if (!input.content?.trim()) {
    errors.push({ field: "content", message: "Conteúdo é obrigatório." });
  }
  if (input.summaryPoints && input.summaryPoints.length > 0) {
    const valid = input.summaryPoints.filter((p) => p.trim());
    if (valid.length < 3 || valid.length > 5) {
      errors.push({
        field: "summaryPoints",
        message: "EM RESUMO deve ter de 3 a 5 pontos factuais.",
      });
    }
  }
  return errors;
}

/** Verifica se o slug já existe em outro artigo. */
export async function slugExists(slug: string, excludeId?: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const row = await db.query.articles.findFirst({
    where: excludeId
      ? and(eq(articles.slug, slug), sql`${articles.id} != ${excludeId}`)
      : eq(articles.slug, slug),
  });
  return Boolean(row);
}

export async function saveTags(db: NonNullable<ReturnType<typeof getDb>>, articleId: string, tagNames: string[]) {
  if (tagNames.length === 0) return;
  // Remove tags atuais e recria (idempotente)
  await db.delete(articleTags).where(eq(articleTags.articleId, articleId));
  const cleaned = [...new Set(tagNames.map((t) => t.trim()).filter(Boolean))].slice(0, 20);
  for (const name of cleaned) {
    const slug = slugify(name);
    if (!slug) continue;
    const existing = await db.query.tags.findFirst({ where: eq(tags.slug, slug) });
    const tagId =
      existing?.id ??
      (await db.insert(tags).values({ name, slug }).returning({ id: tags.id }))[0].id;
    await db.insert(articleTags).values({ articleId, tagId }).onConflictDoNothing();
  }
}

interface WriteContext {
  actorId: string;
  actorRole: string;
}

async function writeAudit(
  db: NonNullable<ReturnType<typeof getDb>>,
  actor: WriteContext,
  action: string,
  entityId: string,
  details: Record<string, unknown>
) {
  await db.insert(auditLogs).values({
    actorId: actor.actorId,
    action,
    entityType: "article",
    entityId,
    details,
  });
}

export async function writeVersion(
  db: NonNullable<ReturnType<typeof getDb>>,
  articleId: string,
  editorId: string,
  title: string,
  content: string | null,
  metadata: Record<string, unknown>
) {
  const last = await db.query.articleVersions.findFirst({
    where: eq(articleVersions.articleId, articleId),
    orderBy: [desc(articleVersions.version)],
  });
  await db.insert(articleVersions).values({
    articleId,
    version: (last?.version ?? 0) + 1,
    title,
    content,
    metadata,
    editorId,
  });
}

function toInsert(input: ArticleInput) {
  const title = input.title.trim();
  const subtitle = input.subtitle?.trim() || null;
  const content = sanitizeEditorialHtml(input.content);
  const summaryPoints =
    input.summaryPoints?.filter((p) => p.trim()).slice(0, 5) ?? null;

  // PRT 023 §4 — padrões SEO determinísticos no fluxo de publicação.
  // Só preenche campos SEO vazios com texto real da própria matéria;
  // FAIL-OPEN: qualquer falha aqui nunca bloqueia publicar/editar.
  let seo: SeoPatch = {};
  try {
    seo = computeSeoPatch({
      title,
      subtitle,
      summaryPoints,
      content,
      seoMetaTitle: input.seoMetaTitle?.trim() || null,
      seoMetaDescription: input.seoMetaDescription?.trim() || null,
      imageAlt: input.imageAlt?.trim() || null,
      imageHero: input.imageHero?.trim() || null,
    }) ?? {};
  } catch {
    seo = {};
  }

  return {
    title,
    slug: input.slug,
    chapeu: input.chapeu?.trim() || null,
    subtitle,
    content,
    summaryPoints: summaryPoints?.length ? summaryPoints : (seo.summaryPoints ?? null),
    serviceInfo: input.serviceInfo ?? null,
    fonte: input.fonte?.trim() || null,
    originalUrl: input.originalUrl?.trim() || null,
    imageHero: input.imageHero?.trim() || null,
    imageOg: input.imageOg?.trim() || null,
    imageCard: input.imageCard?.trim() || null,
    imageAlt: input.imageAlt?.trim() || seo.imageAlt || null,
    imageCredit: input.imageCredit?.trim() || null,
    seoMetaTitle: input.seoMetaTitle?.trim() || seo.seoMetaTitle || null,
    seoMetaDescription: input.seoMetaDescription?.trim() || seo.seoMetaDescription || null,
    destaque: input.destaque ?? "none",
    generateWebStory: input.generateWebStory ?? false,
    categoryId: input.categoryId ?? null,
    cityId: input.cityId ?? null,
    authorId: input.authorId ?? null,
    topicId: input.topicId ?? null,
    latitude: input.latitude?.trim() || null,
    longitude: input.longitude?.trim() || null,
    originalPublishedAt: input.originalPublishedAt
      ? new Date(input.originalPublishedAt)
      : null,
    galleryImages: input.galleryImages?.filter((g) => g.url.trim()) ?? null,
    // PRT 023 §4/§6 — o select de natureza envia "" quando não escolhida;
    // "" viola o enum editorial_nature no Postgres (22P02 → 500). Normaliza
    // para null na fonte única de escrita (defeito pré-existente descoberto
    // na validação do fluxo novo no lab).
    nature: (input.nature?.trim() || null) as ArticleInput["nature"],
    natureReason: input.natureReason?.trim() || null,
  };
}

export interface CreateArticleResult {
  article?: { id: string; slug: string };
  errors?: ServiceError[];
}

/** Cria artigo (rascunho). Perfil: colaborador+. */
export async function createArticle(
  actor: WriteContext,
  input: ArticleInput
): Promise<CreateArticleResult> {
  if (!can(actor.actorRole, "criar")) {
    return { errors: [{ field: "_", message: "Sem permissão para criar notícias." }] };
  }
  const errors = validateArticleInput(input);
  if (errors.length > 0) return { errors };

  const db = getDb();
  if (!db) return { errors: [{ field: "_", message: "Banco indisponível." }] };
  if (await slugExists(input.slug)) {
    return { errors: [{ field: "slug", message: "Este slug já está em uso." }] };
  }

  const row = await db
    .insert(articles)
    .values({ ...toInsert(input), status: "rascunho", createdBy: actor.actorId })
    .returning({ id: articles.id, slug: articles.slug });

  const articleId = row[0].id;
  await writeVersion(db, articleId, actor.actorId, input.title.trim(), input.content, {
    status: "rascunho",
    acao: "criar",
  });
  await saveTags(db, articleId, input.tagNames ?? []);
  await writeAudit(db, actor, "create", articleId, { slug: input.slug });

  return { article: row[0] };
}

export interface UpdateArticleResult {
  article?: { id: string; slug: string; status: ArticleStatus };
  errors?: ServiceError[];
}

/** Edita artigo mantendo o status. Perfil: colaborador+ (próprias), editor+ (qualquer). */
export async function updateArticle(
  actor: WriteContext,
  articleId: string,
  input: ArticleInput,
  isOwner: boolean
): Promise<UpdateArticleResult> {
  const allowed = isOwner ? can(actor.actorRole, "editar") : can(actor.actorRole, "editar_qualquer");
  if (!allowed) {
    return { errors: [{ field: "_", message: "Sem permissão para editar esta notícia." }] };
  }
  const errors = validateArticleInput(input);
  if (errors.length > 0) return { errors };

  const db = getDb();
  if (!db) return { errors: [{ field: "_", message: "Banco indisponível." }] };

  const existing = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
  if (!existing) return { errors: [{ field: "_", message: "Notícia não encontrada." }] };
  if (await slugExists(input.slug, articleId)) {
    return { errors: [{ field: "slug", message: "Este slug já está em uso." }] };
  }

  const [row] = await db
    .update(articles)
    .set({ ...toInsert(input), updatedBy: actor.actorId, updatedAt: new Date() })
    .where(eq(articles.id, articleId))
    .returning({ id: articles.id, slug: articles.slug, status: articles.status });

  await writeVersion(db, articleId, actor.actorId, input.title.trim(), input.content, {
    status: existing.status,
    acao: "editar",
  });
  await saveTags(db, articleId, input.tagNames ?? []);
  await writeAudit(db, actor, "update", articleId, { slug: input.slug, status: existing.status });

  return { article: row };
}

export interface TransitionResult {
  article?: { id: string; slug: string; status: ArticleStatus };
  error?: string;
}

/**
 * Transição de workflow (seções 34/62). Publicar/agendar exigem
 * editor-chefe+; atualização de matéria publicada registra a nota
 * em article_updates; arquivar preserva tudo.
 */
export async function transitionArticle(
  actor: WriteContext,
  articleId: string,
  action: Parameters<typeof canTransition>[2],
  options: { scheduledAt?: string | null; updateNote?: string | null } = {}
): Promise<TransitionResult> {
  const db = getDb();
  if (!db) return { error: "Banco indisponível." };

  const existing = await db.query.articles.findFirst({ where: eq(articles.id, articleId) });
  if (!existing) return { error: "Notícia não encontrada." };

  const result = canTransition(actor.actorRole, existing.status, action);
  if (!result.allowed) return { error: result.reason };

  const patch: Partial<typeof existing> & { publishedAt?: Date | null } = {
    status: result.nextStatus,
    updatedBy: actor.actorId,
    updatedAt: new Date(),
  };

  if (action === "publicar" && existing.status !== "agendada") {
    patch.publishedAt = new Date();
  }
  if (action === "agendar") {
    const when = options.scheduledAt ? new Date(options.scheduledAt) : null;
    if (!when || Number.isNaN(when.getTime())) {
      return { error: "Data de agendamento inválida." };
    }
    patch.publishedAt = when;
  }
  if (action === "atualizar") {
    if (!options.updateNote?.trim()) {
      return { error: "Informe a nota de atualização (o que mudou na matéria)." };
    }
    patch.publishedAt = existing.publishedAt ?? new Date();
  }

  const [row] = await db
    .update(articles)
    .set(patch)
    .where(eq(articles.id, articleId))
    .returning({ id: articles.id, slug: articles.slug, status: articles.status });

  if (action === "atualizar" && options.updateNote) {
    await db.insert(articleUpdates).values({
      articleId,
      note: options.updateNote.trim(),
      createdBy: actor.actorId,
    });
  }

  await writeVersion(db, articleId, actor.actorId, existing.title, existing.content, {
    status: result.nextStatus,
    acao: action,
    publishedAt: patch.publishedAt?.toISOString() ?? null,
  });
  await writeAudit(db, actor, `transition:${action}`, articleId, {
    from: existing.status,
    to: result.nextStatus,
  });

  if (action === "publicar" && row.status === "publicada") {
    // Distribuição assíncrona (seções 14/67) — nunca bloqueia a publicação.
    try {
      const { enqueueForPublishedArticle } = await import("@/lib/jobs");
      await enqueueForPublishedArticle(articleId, actor.actorId);
    } catch (error) {
      console.warn("Falha ao enfileirar distribuição:", String(error));
    }
  }

  return { article: row };
}

/** Listagem administrativa (todas as matérias, qualquer status). */
export async function listArticlesAdmin(params: {
  page?: number;
  limit?: number;
  status?: string;
  q?: string;
  /** PRT 023 §5 — só matérias com algum campo SEO pendente. */
  seoPendente?: boolean;
}): Promise<{
  items: (ReturnType<typeof toArticleLite> & {
    status: ArticleStatus;
    nature: "noticia_jornalistica" | "publicacao_administrativa" | "oportunidade" | "revisao_editorial" | null;
    natureReason: string | null;
    seoPendente: boolean;
  })[];
  total: number;
  page: number;
  pages: number;
}> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 20));
  const db = getDb();
  if (!db) return { items: [], total: 0, page, pages: 1 };

  const conditions: SQL[] = [];
  if (params.status) conditions.push(eq(articles.status, params.status as ArticleStatus));
  if (params.q?.trim()) {
    const term = `%${params.q.trim()}%`;
    conditions.push(
      sql`(${articles.title} ILIKE ${term} OR ${articles.slug} ILIKE ${term})`
    );
  }
  if (params.seoPendente) {
    const seoPendente = or(
      isNull(articles.seoMetaTitle),
      eq(articles.seoMetaTitle, ""),
      isNull(articles.seoMetaDescription),
      eq(articles.seoMetaDescription, ""),
      isNull(articles.summaryPoints),
      sql`jsonb_array_length(${articles.summaryPoints}) = 0`
    );
    if (seoPendente) conditions.push(seoPendente);
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, total] = await Promise.all([
    db.query.articles.findMany({
      where,
      with: { category: true, city: true, author: true },
      orderBy: [desc(articles.updatedAt)],
      limit,
      offset: (page - 1) * limit,
    }),
    db.$count(articles, where),
  ]);

  return {
    items: rows.map((row) => ({
      ...toArticleLite(row),
      status: row.status,
      nature: row.nature,
      natureReason: row.natureReason,
      // PRT 023 §5 — pendente quando algum campo SEO está vazio (sem inventar métrica).
      seoPendente: !(
        row.seoMetaTitle?.trim() &&
        row.seoMetaDescription?.trim() &&
        row.summaryPoints &&
        row.summaryPoints.length > 0
      ),
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

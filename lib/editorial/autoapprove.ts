import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles as articlesTable, editorialQueue, sources } from "@/lib/db/schema/editorial";
import { createArticle, transitionArticle, type ArticleInput } from "@/lib/services/article-service";
import { shouldAutoApprove, type AuditResult } from "@/lib/editorial/audit";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { slugify } from "@/lib/services/article-service";
import { users as communityUsers } from "@/lib/db/schema/community";
import type { EditorialNature } from "@/lib/editorial/classify-nature";

/**
 * AUTOAPROVAÇÃO (seções 43-48 do Notícias AI) — NUNCA aprovação cega.
 * Publica automaticamente apenas quando: fonte configurada como
 * autoaprovada (ou supervisionada com auditoria perfeita), auditoria sem
 * erro crítico, sem duplicidade e com NATUREZA EDITORIAL jornalística
 * (MÓDULO B). Qualquer falha → fila editorial.
 */

export interface AutoApproveResult {
  ok: boolean;
  articleId?: string;
  status: "publicada" | "bloqueada" | "aguardando_revisao" | "erro";
  reason?: string;
}

/** Ator de sistema — usado apenas por processos internos auditados. */
export async function getSystemActor(): Promise<{ actorId: string; actorRole: string }> {
  const db = getDb();
  if (!db) return { actorId: "sistema", actorRole: "administrador" };
  let system = await db.query.users.findFirst({
    where: eq(communityUsers.email, "sistema@conexaonacidade.com.br"),
  });
  if (!system) {
    [system] = await db
      .insert(communityUsers)
      .values({
        email: "sistema@conexaonacidade.com.br",
        name: "Sistema Conexão",
        provider: "sistema",
        role: "administrador",
        isActive: true,
      })
      .onConflictDoNothing({ target: communityUsers.email })
      .returning();
  }
  if (!system) return { actorId: "sistema", actorRole: "administrador" };
  return { actorId: system.id, actorRole: system.role };
}

/**
 * Resultado do classificador de natureza editorial (MÓDULO B).
 * O item só pode ser autopublicado quando nature === "noticia_jornalistica".
 */
export interface NatureGate {
  nature: EditorialNature;
  reason: string;
  confidence?: number;
}

/**
 * Importa o item normalizado da fila como rascunho e — quando a política
 * da fonte permitir, a auditoria for perfeita e a natureza editorial for
 * jornalística — publica imediatamente (AUTOAPROVADA). Caso contrário fica
 * aguardando_revisão/bloqueada. Publicações administrativas, oportunidades
 * e itens em revisão NUNCA são autopublicados: viram rascunho com o motivo
 * registrado (nada é apagado — a redação corrige manualmente se preciso).
 */
export async function importAndAutoApprove(params: {
  sourceId: string | null;
  snapshotId?: string | null;
  normalizedInput: ArticleInput;
  title: string;
  url: string | null;
  audit?: AuditResult;
  actor?: { actorId: string; actorRole: string };
  natureGate?: NatureGate | null;
}): Promise<AutoApproveResult> {
  const db = getDb();
  if (!db) return { ok: false, status: "erro", reason: "Banco indisponível." };

  const source = params.sourceId
    ? await db.query.sources.findFirst({ where: eq(sources.id, params.sourceId) })
    : null;
  const mode = source?.publicationMode ?? "manual";

  // Duplicidade bloqueia SEMPRE a autopublicação (seções 47/54)
  const duplicate = params.url
    ? await findDuplicateArticle({ url: params.url, title: params.title })
    : null;
  if (duplicate) {
    return { ok: false, status: "bloqueada", reason: "Possível duplicidade detectada." };
  }

  const audit = params.audit;
  // GATE MÓDULO B: natureza não jornalística bloqueia a autopublicação,
  // mesmo para fontes autoaprovadas. O item é criado como rascunho com o
  // motivo — preservado para correção manual, nunca publicado em lote.
  const natureBlocks =
    params.natureGate !== null &&
    params.natureGate !== undefined &&
    params.natureGate.nature !== "noticia_jornalistica";
  const canAuto = !natureBlocks && Boolean(audit && shouldAutoApprove(mode, audit));

  const actor = params.actor ?? (await getSystemActor());

  // Cria como rascunho — a matéria nunca nasce publicada sem auditoria.
  let slug = slugify(params.normalizedInput.title).slice(0, 100).replace(/-+$/, "") || `importado-${Date.now()}`;
  let attempts = 0;
  while ((await db.query.articles.findFirst({ where: eq(articlesTable.slug, slug) })) && attempts < 20) {
    attempts += 1;
    slug = `${slug}-${attempts}`;
  }

  const created = await createArticle(actor, {
    ...params.normalizedInput,
    slug,
    nature: params.natureGate?.nature ?? params.normalizedInput.nature ?? null,
    natureReason: params.natureGate?.reason ?? params.normalizedInput.natureReason ?? null,
  });
  if (created.errors) {
    return {
      ok: false,
      status: "erro",
      reason: created.errors.map((e) => e.message).join(" "),
    };
  }
  const articleId = created.article!.id;

  if (canAuto) {
    const published = await transitionArticle(actor, articleId, "publicar");
    if (published.error) {
      return { ok: false, status: "bloqueada", articleId, reason: published.error };
    }
    return { ok: true, status: "publicada", articleId };
  }

  if (natureBlocks) {
    return {
      ok: true,
      status: "bloqueada",
      articleId,
      reason: `Natureza editorial "${params.natureGate!.nature}" — ${params.natureGate!.reason} Criada como rascunho para decisão humana.`,
    };
  }

  return {
    ok: true,
    status: audit?.approved === false ? "bloqueada" : "aguardando_revisao",
    articleId,
    reason: audit?.approved === false
      ? "Auditoria com erro crítico — aguardando revisão humana."
      : "Fonte no modo manual — aguardando publicação editorial.",
  };
}

/** Re-tenta um item da fila (seção 22 — retry individual). */
export async function retryQueueItem(queueItemId: string): Promise<{ ok: boolean; message: string }> {
  const db = getDb();
  if (!db) return { ok: false, message: "Banco indisponível." };
  const item = await db.query.editorialQueue.findFirst({
    where: eq(editorialQueue.id, queueItemId),
  });
  if (!item) return { ok: false, message: "Item não encontrado." };
  await db
    .update(editorialQueue)
    .set({ status: "aguardando_revisao", errors: null, updatedAt: new Date() })
    .where(eq(editorialQueue.id, queueItemId));
  return { ok: true, message: "Item reenviado para revisão." };
}

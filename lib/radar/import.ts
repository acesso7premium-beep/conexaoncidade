import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { radarItems, sources } from "@/lib/db/schema/editorial";
import { slugify } from "@/lib/services/article-service";
import { can } from "@/lib/auth/permissions";
import { auditEditorial } from "@/lib/editorial/audit";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import type { ArticleInput } from "@/lib/services/article-service";

/**
 * IMPORTAÇÃO DO RADAR (seções 30/38 do Notícias AI) — FLUXO ÚNICO:
 * a detecção passa por AUDITORIA + DEDUPLICAÇÃO e converge para a
 * FILA EDITORIAL; só publica sozinha quando a fonte é AUTOAPROVADA
 * e a auditoria é perfeita (nunca aprovação cega — seção 47).
 */

export interface ImportRadarResult {
  article?: { id: string; slug: string };
  status?: string;
  error?: string;
}

export async function importRadarItem(
  actor: { actorId: string; actorRole: string },
  itemId: string
): Promise<ImportRadarResult> {
  if (!can(actor.actorRole, "criar")) {
    return { error: "Sem permissão para importar notícias." };
  }
  const db = getDb();
  if (!db) return { error: "Banco indisponível." };

  const item = await db.query.radarItems.findFirst({ where: eq(radarItems.id, itemId) });
  if (!item) return { error: "Detecção não encontrada." };
  if (item.status !== "novo" && item.status !== "analisando") {
    return { error: `Esta detecção já foi ${item.status === "importado" ? "importada" : "ignorada"}.` };
  }
  if (item.duplicateOfArticleId) {
    return {
      error: "Possível duplicidade — confirme na página de análise antes de importar.",
    };
  }

  const source = await db.query.sources.findFirst({ where: eq(sources.id, item.sourceId) });

  const content = item.excerpt
    ? `<p>${item.excerpt.replace(/\n+/g, "</p><p>")}</p>`
    : "<p>Conteúdo a ser apurado pela redação.</p>";

  const duplicate = await findDuplicateArticle({ url: item.url, title: item.title });

  const normalizedInput: ArticleInput = {
    title: item.title,
    slug: slugify(item.title).slice(0, 100) || `radar-${Date.now()}`,
    content,
    fonte: source?.name ?? null,
    originalUrl: item.url,
    originalPublishedAt: item.publishedAt?.toISOString() ?? null,
    imageCard: item.imageUrl,
    imageHero: item.imageUrl,
    imageAlt: item.imageUrl ? `Imagem: ${item.title}` : null,
    summaryPoints: null,
  };

  const audit = auditEditorial({
    hasSource: Boolean(source),
    originalPublishedAt: item.publishedAt?.toISOString() ?? null,
    title: item.title,
    content,
    imageBelongsToArticle: Boolean(item.imageUrl),
    hasImage: Boolean(item.imageUrl),
    categoryValid: true,
    tags: [],
    seoMetaDescription: item.excerpt?.slice(0, 200) ?? null,
    seoMetaTitle: null,
    htmlHasScript: false,
    duplicate: Boolean(duplicate),
    excerpt: item.excerpt,
  });

  // Fluxo único: importa e autoaprova somente conforme a política da fonte.
  const result = await importAndAutoApprove({
    sourceId: item.sourceId,
    normalizedInput,
    title: item.title,
    url: item.url,
    audit,
    actor,
  });

  if (!result.ok || !result.articleId) {
    return { error: result.reason ?? "Falha ao importar a detecção." };
  }

  await db
    .update(radarItems)
    .set({
      status: "importado",
      importedArticleId: result.articleId,
      reviewedAt: new Date(),
      reviewedBy: actor.actorId,
    })
    .where(eq(radarItems.id, item.id));

  return {
    article: { id: result.articleId, slug: normalizedInput.slug },
    status: result.status,
  };
}

/** Ação IGNORAR — mantém a detecção para histórico. */
export async function ignoreRadarItem(
  actor: { actorId: string },
  itemId: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: "Banco indisponível." };
  const item = await db.query.radarItems.findFirst({ where: eq(radarItems.id, itemId) });
  if (!item) return { ok: false, error: "Detecção não encontrada." };
  await db
    .update(radarItems)
    .set({ status: "ignorado", reviewedAt: new Date(), reviewedBy: actor.actorId })
    .where(eq(radarItems.id, itemId));
  return { ok: true };
}

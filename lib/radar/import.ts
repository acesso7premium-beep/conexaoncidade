import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, radarItems, sources } from "@/lib/db/schema/editorial";
import { createArticle, slugify } from "@/lib/services/article-service";
import { can } from "@/lib/auth/permissions";

/**
 * IMPORTAÇÃO DO RADAR (seção 38) — ação IMPORTA da redação.
 * Cria uma matéria como RASCUNHO (nunca publicada automaticamente),
 * registrando a fonte e a URL original para rastreabilidade.
 */

export interface ImportRadarResult {
  article?: { id: string; slug: string };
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

  // Título truncado vira slug único; colisão gera sufixo numérico.
  let slug = slugify(item.title).slice(0, 100) || `radar-${Date.now()}`;
  let attempts = 0;
  while ((await db.query.articles.findFirst({ where: eq(articles.slug, slug) })) && attempts < 20) {
    attempts += 1;
    slug = `${slug}-${attempts}`;
  }

  const content = item.excerpt
    ? `<p>${item.excerpt.replace(/\n+/g, "</p><p>")}</p>`
    : "<p>Conteúdo a ser apurado pela redação.</p>";

  const result = await createArticle(actor, {
    title: item.title,
    slug,
    content,
    fonte: source?.name ?? null,
    originalUrl: item.url,
    imageCard: item.imageUrl,
    imageHero: item.imageUrl,
    imageAlt: item.imageUrl ? `Imagem: ${item.title}` : null,
    summaryPoints: null,
    // Data original da fonte — nunca substituída pela data técnica (seção 32).
    originalPublishedAt: item.publishedAt?.toISOString() ?? null,
  });

  if (result.errors) {
    return { error: result.errors.map((e) => e.message).join(" ") };
  }

  await db
    .update(radarItems)
    .set({
      status: "importado",
      importedArticleId: result.article!.id,
      reviewedAt: new Date(),
      reviewedBy: actor.actorId,
    })
    .where(eq(radarItems.id, item.id));

  return { article: result.article };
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

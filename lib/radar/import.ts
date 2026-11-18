import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { radarItems, sources } from "@/lib/db/schema/editorial";
import { slugify } from "@/lib/services/article-service";
import { can } from "@/lib/auth/permissions";
import { auditEditorial } from "@/lib/editorial/audit";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { stripWidgetNoise } from "@/lib/editorial/sanitize";
import { buildReferenceContent } from "@/lib/municipal/connector";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";
import { classifyArticle } from "@/lib/editorial/classify";
import { classifyNature } from "@/lib/editorial/classify-nature";
import { categories, cities } from "@/lib/db/schema/taxonomy";
import type { ArticleInput } from "@/lib/services/article-service";

/**
 * IMPORTAÇÃO DO RADAR (seções 30/38 do Notícias AI) — FLUXO ÚNICO:
 * a detecção passa por AUDITORIA + DEDUPLICAÇÃO e converge para a
 * FILA EDITORIAL; só publica sozinha quando a fonte é AUTOAPROVADA
 * e a auditoria é perfeita (nunca aprovação cega — seção 47).
 *
 * PADRÃO CONEXÃO DE NOTÍCIAS (21/09/2026):
 *  - Conteúdo INTEGRAL da matéria (95–105% do volume original) — extraído
 *    da página oficial; o excerpt do feed é usado somente como fallback.
 *  - Imagens exclusivamente da própria matéria (hero/og/card + galeria),
 *    com alt acessível e crédito (explícito ou identificação institucional).
 */

export interface ImportRadarResult {
  article?: { id: string; slug: string };
  status?: string;
  error?: string;
}

/** Lide em negrito: primeiro parágrafo do conteúdo (PADRÃO §9.1). */
function boldFirstParagraph(content: string): string {
  return content.replace(/^<p>/, "<p><strong>").replace(/<\/p>/, "</strong></p>");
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
  const city = source?.cityId
    ? await db.query.cities.findFirst({ where: eq(cities.id, source.cityId) })
    : null;

  // MODOS DE REUSO (§11 da missão):
  //  - "integral" (padrão histórico, fontes de Cotia): conteúdo completo
  //    extraído da página oficial (95–105% do volume original).
  //  - "referencia" (fontes regionais G2): metadados + resumo permitido +
  //    link para a fonte original — NUNCA presume republicação integral
  //    de conteúdo alheio.
  const reuseConfig = (source?.config ?? {}) as { reuse?: string };
  const reuseMode = reuseConfig.reuse === "referencia" ? "referencia" : "integral";

  // ── Extração da página oficial ──
  // referencia: somente metadados (título/resumo/imagem og) para compor
  // o verbete de referência — o corpo da matéria NÃO é extraído.
  let fullContent: string | null = null;
  let extractedImages: { url: string; alt?: string | null; credit?: string | null }[] = [];
  let heroCredit: string | null = null;
  let pageExcerpt: string | null = null;
  let fetchError: string | null = null;
  try {
    const html = await fetchPageSafe(item.url);
    const ex = extractFromHtml(html, item.url);
    if (reuseMode === "integral") {
      fullContent = ex.contentHtml;
    }
    extractedImages = ex.images ?? [];
    heroCredit = ex.heroCredit;
    pageExcerpt = ex.excerpt;
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  // Fallback honesto quando a página não pôde ser extraída.
  // F2 (PRT 024): rótulos de widgets de acessibilidade de sites-fonte são
  // descartados na importação — a a11y PRÓPRIA do Portal não é afetada.
  const content =
    reuseMode === "referencia"
      ? buildReferenceContent({ excerpt: pageExcerpt ?? item.excerpt, sourceName: source?.name ?? null })
      : fullContent
        ? boldFirstParagraph(stripWidgetNoise(fullContent))
        : item.excerpt
          ? `<p>${item.excerpt.replace(/\n+/g, "</p><p>")}</p>`
          : "<p>Conteúdo a ser apurado pela redação.</p>";

  const heroUrl = extractedImages[0]?.url ?? item.imageUrl ?? null;
  const heroAlt =
    extractedImages[0]?.alt ??
    (heroUrl ? `Imagem: ${item.title}` : null);
  // PADRÃO §19: crédito explícito quando disponível; senão identificação institucional
  const imageCredit =
    heroCredit ?? (heroUrl ? (source?.name ?? null) : null);

  const duplicate = await findDuplicateArticle({ url: item.url, title: item.title });

  // ── Classificação editorial (PADRÃO §15/§16: categoria + tags) ──
  const classification = classifyArticle({
    title: item.title,
    content,
    cityName: city?.name ?? null,
  });
  const category = await db.query.categories.findFirst({
    where: eq(categories.slug, classification.categorySlug),
  });

  const normalizedInput: ArticleInput = {
    title: item.title,
    slug: slugify(item.title).slice(0, 100).replace(/-+$/, "") || `radar-${Date.now()}`,
    content,
    subtitle: pageExcerpt?.slice(0, 160) ?? null,
    fonte: source?.name ?? null,
    originalUrl: item.url,
    originalPublishedAt: item.publishedAt?.toISOString() ?? null,
    imageCard: heroUrl,
    imageHero: heroUrl,
    imageOg: heroUrl,
    imageAlt: heroAlt,
    imageCredit,
    galleryImages: extractedImages.slice(1, 12).map((img) => ({
      url: img.url,
      alt: img.alt ?? null,
      credit: img.credit ?? null,
    })),
    categoryId: category?.id ?? null,
    tagNames: classification.tagNames,
    summaryPoints: null,
  };

  const audit = auditEditorial({
    hasSource: Boolean(source),
    originalPublishedAt: item.publishedAt?.toISOString() ?? null,
    title: item.title,
    content,
    imageBelongsToArticle: Boolean(heroUrl),
    hasImage: Boolean(heroUrl),
    categoryValid: true,
    tags: [],
    seoMetaDescription: (pageExcerpt ?? item.excerpt)?.slice(0, 200) ?? null,
    seoMetaTitle: null,
    htmlHasScript: false,
    duplicate: Boolean(duplicate),
    excerpt: pageExcerpt ?? item.excerpt,
  });

  // GATE MÓDULO B — natureza editorial decide ANTES de qualquer publicação.
  const nature = classifyNature({
    title: item.title,
    content,
    sourceName: source?.name ?? null,
    sourceType: source?.type ?? null,
    url: item.url,
  });

  // Fluxo único: importa e autoaprova somente conforme a política da fonte.
  const result = await importAndAutoApprove({
    sourceId: item.sourceId,
    normalizedInput,
    title: item.title,
    url: item.url,
    audit,
    actor,
    natureGate: {
      nature: nature.nature,
      reason: nature.reason,
      confidence: nature.confidence,
    },
  });

  if (!result.ok || !result.articleId) {
    return { error: result.reason ?? "Falha ao importar a detecção." };
  }

  if (fetchError && !fullContent) {
    console.warn(`[radar] extração integral falhou para ${item.url} — usou excerpt (${fetchError})`);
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

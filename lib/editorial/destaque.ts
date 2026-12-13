/**
 * DESTAQUE AUTOMÁTICO COM GATE DE NATUREZA (PRT 019 · MÓDULO C)
 * =====================================================================
 * Os importadores publicavam e, historicamente, aplicavam destaque
 * (featured/home) e geravam registro no Conexão Agora (live_updates)
 * SEM checar a natureza editorial — foi o caminho que colocou os
 * editais 07/08/09-2026 na manchete e no destaque da home.
 *
 * Regra (MÓDULO B estendido): destaque automático e Conexão Agora são
 * PRIVILÉGIO de notícia jornalística. Publicações administrativas,
 * oportunidades e itens em revisão NUNCA recebem destaque automático
 * nem geram registro em live_updates. O gate do importAndAutoApprove
 * (MÓDULO B) já mantém esses itens como rascunho; este helper é a
 * SEGUNDA camada de defesa para o caminho de publicação forçada dos
 * importadores (transitionArticle direto em "aguardando_revisao").
 *
 * Nada é apagado: o artigo publicado permanece acessível pela URL
 * direta e visível no painel — apenas sai dos feeds jornalísticos.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles as articlesTable, liveUpdates } from "@/lib/db/schema/editorial";
import type { EditorialNature } from "@/lib/editorial/classify-nature";

/**
 * Elegibilidade para destaque automático + Conexão Agora.
 * NULL = histórico anterior à classificação — importadores novos sempre
 * classificam; ser estrito impede que qualquer item sem natureza
 * jornalística confirmada receba destaque automático.
 */
export function canAutoHighlight(nature: EditorialNature | null | undefined): boolean {
  return nature === "noticia_jornalistica";
}

export interface AutoHighlightParams {
  db: NonNullable<ReturnType<typeof getDb>>;
  articleId: string;
  cityId: string;
  /** Rótulo de origem exibido no Conexão Agora (ex.: "Prefeitura de Cotia"). */
  local: string;
  title: string;
  description?: string | null;
  slug: string;
  actorId: string;
  /** Slots de secundárias na home (padrão histórico dos importadores). */
  homeSlots?: number;
}

export interface AutoHighlightResult {
  highlighted: boolean;
  reason: string | null;
}

/**
 * Aplica destaque automático (featured/home) e gera o registro do
 * Conexão Agora SOMENTE quando a natureza do artigo é jornalística.
 * Re-lê o artigo no banco (não confia no chamador) — camada de defesa.
 */
export async function applyAutoHighlight(
  params: AutoHighlightParams
): Promise<AutoHighlightResult> {
  const { db, articleId, cityId, local, title, description, slug, actorId } = params;
  const homeSlots = params.homeSlots ?? 3;

  const artigo = await db.query.articles.findFirst({
    where: eq(articlesTable.id, articleId),
  });
  if (!artigo) {
    return { highlighted: false, reason: "artigo não encontrado" };
  }

  if (!canAutoHighlight(artigo.nature)) {
    return {
      highlighted: false,
      reason: `natureza "${artigo.nature ?? "NULL"}" não elegível para destaque automático`,
    };
  }

  // Destaque automático (hero da home nunca fica vazio)
  const featured = await db.query.articles.findFirst({
    where: eq(articlesTable.destaque, "featured"),
  });
  if (!featured) {
    await db
      .update(articlesTable)
      .set({ destaque: "featured" })
      .where(eq(articlesTable.id, articleId));
  } else {
    const homeArticles = await db.query.articles.findMany({
      where: eq(articlesTable.destaque, "home"),
      limit: homeSlots,
    });
    if (homeArticles.length < homeSlots) {
      await db
        .update(articlesTable)
        .set({ destaque: "home" })
        .where(eq(articlesTable.id, articleId));
    }
  }

  // Conexão Agora (live_updates — com miniatura do próprio artigo)
  await db.insert(liveUpdates).values({
    title,
    description: description ?? null,
    time: new Date(),
    cityId,
    local,
    url: `/noticia/${slug}`,
    imageUrl: artigo.imageCard ?? null,
    priority: "info",
    isActive: true,
    publishedBy: actorId,
  });

  return { highlighted: true, reason: null };
}

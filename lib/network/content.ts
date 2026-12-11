/**
 * NETWORK — Serviço de conteúdo com isolamento por tenant (PRT 004 §15).
 *
 * Porta a VIEW `tenant_visible_articles` do franchise_lab para a camada
 * de serviço: 1 artigo × N distribuições; visibilidade exige tenant com
 * status ativo/homologacao e distribuição publicada. Consultas SEMPRE
 * filtradas por tenant no backend (nunca no frontend).
 */

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentDistributions, tenants } from "@/lib/db/schema/network";
import { articles } from "@/lib/db/schema/editorial";

/** Status de tenant que enxergam conteúdo distribuído. */
const VISIBLE_TENANT_STATUS = ["ativo", "homologacao"] as const;

export interface VisibleArticle {
  articleId: string;
  title: string;
  slug: string;
  scope: string;
  exclusivo: boolean;
  publicadoEm: Date | null;
}

/**
 * Artigos visíveis para um tenant (isolamento no backend).
 * Retorna [] quando o tenant não está ativo/homologacao (licença
 * suspensa/encerrada = conteúdo invisível — teste T6 do lab).
 */
export async function listVisibleArticles(tenantId: string): Promise<VisibleArticle[]> {
  const db = getDb();
  if (!db) return [];

  const tenant = await db.query.tenants.findFirst({
    where: and(
      eq(tenants.id, tenantId),
      inArray(tenants.status, VISIBLE_TENANT_STATUS)
    ),
  });
  if (!tenant) return [];

  const rows = await db
    .select({
      articleId: contentDistributions.articleId,
      title: articles.title,
      slug: articles.slug,
      scope: contentDistributions.scope,
      exclusivo: contentDistributions.exclusivo,
      publicadoEm: contentDistributions.publicadoEm,
    })
    .from(contentDistributions)
    .innerJoin(articles, eq(articles.id, contentDistributions.articleId))
    .where(
      and(
        eq(contentDistributions.tenantId, tenantId),
        isNotNull(contentDistributions.publicadoEm)
      )
    );

  return rows;
}

/**
 * Um artigo municipal exclusivo de OUTRO tenant jamais aparece para este
 * tenant (isolamento horizontal). Artigos nacionais distribuídos aparecem
 * em todos os tenants autorizados sem duplicar o registro.
 */
export async function listArticleTenantIds(articleId: string): Promise<string[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({ tenantId: contentDistributions.tenantId })
    .from(contentDistributions)
    .where(eq(contentDistributions.articleId, articleId));
  return rows.map((r) => r.tenantId);
}

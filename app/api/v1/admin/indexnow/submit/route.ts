import { and, desc, gte } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { indexnowSubmissions } from "@/lib/db/schema/indexnow";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { enqueueAndSubmit, urlRevision } from "@/lib/indexnow/client";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { siteConfig } from "@/lib/config";

/**
 * PRT 012 FASE F — POST /api/v1/admin/indexnow/submit (decisão 4 autorizada).
 * Submete as URLs públicas elegíveis alteradas nas últimas 24h. Distingue
 * SUBMISSAO_ACEITA (resposta do endpoint) de INDEXACAO_CONFIRMADA (nunca
 * afirmada). Nunca sobe rascunhos/privados.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para submeter ao IndexNow.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const key = process.env.INDEXNOW_KEY;
  if (!key) return apiError("not_configured", "Chave IndexNow não configurada.", 503);

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await db.query.articles.findMany({
    where: and(
      articleVisibilitySql(new Date().toISOString()),
      gte(articles.updatedAt, since)
    ),
    orderBy: [desc(articles.updatedAt)],
    columns: { slug: true, updatedAt: true },
    limit: 500,
  });

  const host = new URL(siteConfig.url).host;
  const result = await enqueueAndSubmit(
    rows.map((a) => ({
      url: `${siteConfig.url}/noticia/${a.slug}`,
      revision: urlRevision(a.slug, a.updatedAt),
    })),
    { host, key, keyLocation: `${siteConfig.url}/${key}.txt` }
  );

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "indexnow",
    action: "submit",
    delta: result,
    origin: "web",
  });

  return ok(result);
}

/** GET — estado da fila (histórico real, sem métrica simulada). */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.indexnowSubmissions.findMany({
    orderBy: [desc(indexnowSubmissions.createdAt)],
    limit: 50,
  });
  return ok({ items: rows });
}

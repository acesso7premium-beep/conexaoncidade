import { NextResponse, type NextRequest } from "next/server";
import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { distributionChannels, distributionJobs } from "@/lib/db/schema/distribution";
import { articles } from "@/lib/db/schema/editorial";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/distribution — configuração de canais + jobs
 * REAIS de distribuição (somente leitura). As ações existentes
 * (set_channel_mode/retry_job/regenerate) permanecem na rota nativa da
 * Redação nesta fase — decisão documentada (não ampliar a superfície de
 * escrita da ponte sem necessidade operacional).
 *
 * Nota: a tabela distributionJobs NÃO tem relations() registradas no
 * schema; o título do artigo é resolvido por consulta separada (sem
 * alterar o schema compartilhado).
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const [channels, jobs] = await Promise.all([
    db.query.distributionChannels.findMany({ orderBy: [distributionChannels.channel] }),
    db.query.distributionJobs.findMany({
      orderBy: [desc(distributionJobs.updatedAt)],
      limit: 200,
    }),
  ]);

  const articleIds = [...new Set(jobs.map((j) => j.articleId).filter(Boolean))];
  const articleRows = articleIds.length
    ? await db.query.articles.findMany({
        where: inArray(articles.id, articleIds),
        columns: { id: true, title: true, slug: true },
      })
    : [];
  const titleById = new Map(articleRows.map((a) => [a.id, a]));

  return NextResponse.json({
    ok: true,
    channels: channels.map((c) => ({
      channel: c.channel,
      mode: c.mode,
      updatedAt: c.updatedAt ? new Date(c.updatedAt).toISOString() : null,
    })),
    jobs: jobs.map((j) => ({
      id: j.id,
      articleId: j.articleId,
      articleTitle: titleById.get(j.articleId)?.title ?? null,
      channel: j.channel,
      status: j.status,
      externalId: j.externalId ?? null,
      externalUrl: j.externalUrl ?? null,
      error: j.error ?? null,
      attempts: j.attempts,
      nextRetryAt: j.nextRetryAt ? new Date(j.nextRetryAt).toISOString() : null,
      updatedAt: new Date(j.updatedAt).toISOString(),
    })),
  });
}

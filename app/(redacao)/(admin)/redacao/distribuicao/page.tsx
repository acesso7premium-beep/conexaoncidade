import { desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { distributionChannels, distributionJobs } from "@/lib/db/schema/distribution";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { webstories } from "@/lib/db/schema/media";
import { getCsrfToken } from "@/lib/auth/csrf";
import { ChannelModeSelect, JobActions } from "@/components/admin/distribution-controls";

export const dynamic = "force-dynamic";

const CHANNEL_LABELS: Record<string, string> = {
  webstory: "Web Story",
  translate_en: "Tradução EN",
  translate_es: "Tradução ES",
  facebook: "Facebook",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  x: "X",
  conexao_id: "Conexão ID",
  conexao_post: "Conexão Post",
};

const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente",
  processando: "Processando",
  publicado: "Publicado",
  erro: "Erro",
  nao_configurado: "Não configurado",
  cancelado: "Cancelado",
};

/** PAINEL DE DISTRIBUIÇÃO (seções 26-30/65/71) — modos + status + retry. */
export default async function DistribuicaoPage() {
  const db = getDb();
  if (!db) return <p>Banco indisponível.</p>;

  const csrf = (await getCsrfToken()) ?? "";
  const channels = await db.query.distributionChannels.findMany({
    orderBy: [distributionChannels.channel],
  });

  const jobs = await db.query.distributionJobs.findMany({
    orderBy: [desc(distributionJobs.updatedAt)],
    limit: 60,
  });

  // Artigos referenciados (sem relação drizzle — busca separada)
  const articleRows = jobs.length
    ? await db.query.articles.findMany({
        where: inArray(articles.id, [...new Set(jobs.map((j) => j.articleId))]),
      })
    : [];
  const articleById = new Map(articleRows.map((a) => [a.id, a]));

  // Mapa por artigo para exibir status lado a lado
  const byArticle = new Map<string, { title: string; slug: string; jobs: typeof jobs }>();
  for (const job of jobs) {
    const article = articleById.get(job.articleId);
    if (!article) continue;
    const key = article.id;
    if (!byArticle.has(key)) {
      byArticle.set(key, { title: article.title, slug: article.slug, jobs: [] });
    }
    byArticle.get(key)!.jobs.push(job);
  }

  return (
    <div className="space-y-8 p-6">
      <div>
        <h1 className="font-editorial text-2xl font-bold text-ink">Distribuição</h1>
        <p className="text-sm text-ink-soft">
          Web Stories, traduções e redes sociais — modos globais e status por notícia.
        </p>
      </div>

      {/* Canais globais */}
      <section aria-labelledby="canais-titulo" className="rounded-xl border border-line bg-background p-5">
        <h2 id="canais-titulo" className="font-editorial text-lg font-bold text-ink">
          Canais (modo global)
        </h2>
        <p className="mb-4 text-xs text-ink-faint">
          AUTOMÁTICO roda na publicação · MANUAL só com ação do editor · OFF desligado.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((channel) => (
            <div
              key={channel.channel}
              className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2"
            >
              <span className="text-sm font-semibold text-ink">
                {CHANNEL_LABELS[channel.channel] ?? channel.channel}
              </span>
              <ChannelModeSelect channel={channel.channel} mode={channel.mode} csrf={csrf} />
            </div>
          ))}
        </div>
      </section>

      {/* Status por notícia */}
      <section aria-labelledby="status-titulo" className="rounded-xl border border-line bg-background p-5">
        <h2 id="status-titulo" className="font-editorial text-lg font-bold text-ink">
          Status por notícia (recentes)
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-faint">
                <th className="py-2 pr-4">Notícia</th>
                {channels.map((c) => (
                  <th key={c.channel} className="py-2 pr-2">
                    {CHANNEL_LABELS[c.channel] ?? c.channel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...byArticle.values()].map((row) => (
                <tr key={row.slug} className="border-b border-line/60 align-top">
                  <td className="max-w-56 py-3 pr-4">
                    <Link
                      href={`/redacao/noticias/${row.jobs[0].articleId}`}
                      className="line-clamp-2 font-semibold text-ink hover:underline"
                    >
                      {row.title}
                    </Link>
                  </td>
                  {channels.map((c) => {
                    const job = row.jobs.find((j) => j.channel === c.channel);
                    if (!job) {
                      return (
                        <td key={c.channel} className="py-3 pr-2 text-xs text-ink-faint">
                          —
                        </td>
                      );
                    }
                    return (
                      <td key={c.channel} className="py-3 pr-2">
                        <div className="flex flex-col gap-1">
                          <span
                            className={
                              job.status === "publicado"
                                ? "text-xs font-bold text-success"
                                : job.status === "erro"
                                  ? "text-xs font-bold text-danger"
                                  : job.status === "nao_configurado"
                                    ? "text-xs font-semibold text-ink-faint"
                                    : "text-xs font-semibold text-warning"
                            }
                          >
                            {STATUS_LABELS[job.status] ?? job.status}
                          </span>
                          <JobActions
                            jobId={job.id}
                            articleId={job.articleId}
                            channel={job.channel}
                            status={job.status}
                            csrf={csrf}
                          />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
              {byArticle.size === 0 && (
                <tr>
                  <td colSpan={channels.length + 1} className="py-8 text-center text-ink-faint">
                    Nenhum job de distribuição ainda — publique uma notícia para começar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

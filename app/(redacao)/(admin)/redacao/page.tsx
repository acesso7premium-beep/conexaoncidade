import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, auditLogs } from "@/lib/db/schema/editorial";
import { formatDateTimePtBR } from "@/lib/format";
import type { ArticleStatus } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Dashboard — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Dashboard editorial (seção 69). */
export default async function DashboardPage() {
  const db = getDb();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const publishedToday = db
    ? await db.$count(
        articles,
        and(gte(articles.publishedAt, startOfDay), eq(articles.status, "publicada"))
      )
    : 0;

  const countByStatus = async (status: ArticleStatus) =>
    db ? await db.$count(articles, eq(articles.status, status)) : 0;

  const [rascunhos, emRevisao, agendadas, publicadas] = await Promise.all([
    countByStatus("rascunho"),
    countByStatus("em_revisao"),
    countByStatus("agendada"),
    countByStatus("publicada"),
  ]);

  const recentActivity = db
    ? await db.query.auditLogs.findMany({
        with: { actor: true },
        orderBy: [desc(auditLogs.createdAt)],
        limit: 8,
      })
    : [];

  const cards = [
    { label: "Publicadas hoje", value: publishedToday, href: "/redacao/noticias?status=publicada", tone: "bg-primary text-white" },
    { label: "Rascunhos", value: rascunhos, href: "/redacao/noticias?status=rascunho", tone: "bg-surface-strong text-ink" },
    { label: "Aguardando revisão", value: emRevisao, href: "/redacao/noticias?status=em_revisao", tone: "bg-warning/15 text-warning" },
    { label: "Agendadas", value: agendadas, href: "/redacao/noticias?status=agendada", tone: "bg-info/15 text-info" },
    { label: "Publicadas", value: publicadas, href: "/redacao/noticias?status=publicada", tone: "bg-success/15 text-success" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-ink">Dashboard</h1>
          <p className="text-sm text-ink-soft">Visão geral da operação editorial.</p>
        </div>
        <Link
          href="/redacao/noticias/nova"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          + Nova notícia
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className={`rounded-xl p-4 shadow-card transition-shadow hover:shadow-card-hover ${card.tone}`}
          >
            <p className="font-editorial text-3xl font-bold tabular-nums">{card.value}</p>
            <p className="mt-1 text-xs font-semibold">{card.label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="atividade-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="atividade-titulo" className="text-sm font-bold text-ink">
            Atividade recente
          </h2>
          {recentActivity.length > 0 ? (
            <ul className="mt-3 divide-y divide-line">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-ink">
                    <strong>{entry.actor?.name ?? "Sistema"}</strong>{" "}
                    <span className="text-ink-soft">
                      {ACTION_LABELS[entry.action] ?? entry.action}
                    </span>
                  </span>
                  <time
                    dateTime={entry.createdAt.toISOString()}
                    className="shrink-0 text-xs tabular-nums text-ink-faint"
                  >
                    {formatDateTimePtBR(entry.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-faint">Nenhuma atividade registrada ainda.</p>
          )}
        </section>

        <section aria-labelledby="proximos-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="proximos-titulo" className="text-sm font-bold text-ink">
            Módulos em preparação
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li>• Radar Conexão — monitoramento de fontes (Fase 9)</li>
            <li>• Analytics editorial e mais lidas (Fase 15)</li>
            <li>• Agenda, Serviços e Empregos (Fase 11)</li>
            <li>• Conexão TV e Web Stories (Fase 12)</li>
            <li>• Publicidade — Conexão Ads (Fase 14)</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  create: "criou uma notícia",
  update: "editou uma notícia",
  "transition:enviar_revisao": "enviou para revisão",
  "transition:aprovar": "aprovou",
  "transition:agendar": "agendou",
  "transition:publicar": "publicou",
  "transition:atualizar": "atualizou uma notícia publicada",
  "transition:arquivar": "arquivou",
  "transition:desarquivar": "desarquivou",
};

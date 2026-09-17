import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ExternalLink, Radar as RadarIcon, TriangleAlert } from "lucide-react";
import { CsrfInput } from "@/components/admin/csrf-input";
import { getDb } from "@/lib/db";
import { articles, radarItems, sources } from "@/lib/db/schema/editorial";
import { formatDateTimePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Analisar detecção — Radar Conexão" };

export const dynamic = "force-dynamic";

/**
 * Página de análise da detecção (seção 38) — fonte, título, resumo,
 * possível duplicidade e as ações IMPORTAR / IGNORAR.
 * Importar cria RASCUNHO — nunca publica automaticamente.
 */
export default async function RadarItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { id } = await params;
  const { erro } = await searchParams;
  const db = getDb();
  if (!db) notFound();

  const item = await db.query.radarItems.findFirst({ where: eq(radarItems.id, id) });
  if (!item) notFound();

  const [source, duplicate, imported] = await Promise.all([
    db.query.sources.findFirst({ where: eq(sources.id, item.sourceId) }),
    item.duplicateOfArticleId
      ? db.query.articles.findFirst({ where: eq(articles.id, item.duplicateOfArticleId) })
      : null,
    item.importedArticleId
      ? db.query.articles.findFirst({ where: eq(articles.id, item.importedArticleId) })
      : null,
  ]);

  const alreadyHandled = item.status === "importado" || item.status === "ignorado";

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs text-ink-faint">
        <Link href="/redacao/radar" className="font-semibold text-primary-dark hover:underline">
          ← Voltar ao Radar
        </Link>
      </p>

      <h1 className="mt-2 flex items-center gap-2 font-editorial text-2xl font-bold text-ink">
        <RadarIcon className="size-6 text-primary" aria-hidden />
        Nova publicação detectada
      </h1>

      {erro && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}

      <div className="mt-5 rounded-xl border border-line bg-background p-5 shadow-card">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">Fonte</dt>
            <dd className="mt-0.5 font-semibold text-ink">{source?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">Título</dt>
            <dd className="mt-0.5 font-editorial text-lg font-bold text-ink">{item.title}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">Publicado em</dt>
            <dd className="mt-0.5 text-ink-soft">
              {item.publishedAt ? formatDateTimePtBR(item.publishedAt) : "data não informada pelo feed"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">Resumo técnico</dt>
            <dd className="mt-0.5 leading-relaxed text-ink-soft">
              {item.excerpt ?? "O feed não trouxe resumo."}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">URL</dt>
            <dd className="mt-0.5">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 break-all text-primary-dark hover:underline"
              >
                {item.url} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            </dd>
          </div>
          {item.imageUrl && (
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">Imagem detectada</dt>
              <dd className="mt-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagem externa da fonte */}
                <img src={item.imageUrl} alt="" className="max-h-48 rounded-lg border border-line" />
              </dd>
            </div>
          )}
        </dl>
      </div>

      {duplicate && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-warning/50 bg-warning/10 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="text-sm">
            <p className="font-bold text-warning">
              Possível notícia já cadastrada (similaridade {item.duplicateScore}%)
            </p>
            <p className="mt-1 text-ink">
              <Link
                href={`/redacao/noticias/${duplicate.id}`}
                className="font-semibold text-ink underline decoration-line hover:text-primary-dark"
              >
                {duplicate.title}
              </Link>
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Recomendação: compare com a matéria existente antes de importar.
            </p>
          </div>
        </div>
      )}

      {imported && (
        <div className="mt-4 rounded-xl border border-success/40 bg-success/10 p-4 text-sm">
          <p className="font-bold text-success">Já importada como rascunho</p>
          <Link href={`/redacao/noticias/${imported.id}`} className="mt-1 inline-block font-semibold text-ink underline hover:text-primary-dark">
            {imported.title}
          </Link>
        </div>
      )}

      {!alreadyHandled && (
        <div className="mt-5 flex flex-wrap gap-3">
          <form method="post" action={`/api/v1/admin/radar/items/${item.id}`}>
            <CsrfInput />
            <input type="hidden" name="acao" value="importar" />
            <button
              type="submit"
              className="rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
            >
              Importar como rascunho
            </button>
          </form>
          <form method="post" action={`/api/v1/admin/radar/items/${item.id}`}>
            <CsrfInput />
            <input type="hidden" name="acao" value="ignorar" />
            <button
              type="submit"
              className="rounded-lg border border-line bg-background px-6 py-2.5 text-sm font-bold text-ink-soft transition-colors hover:border-danger hover:text-danger"
            >
              Ignorar
            </button>
          </form>
          <p className="w-full text-[11px] text-ink-faint">
            A importação cria uma matéria em <strong>rascunho</strong> com fonte e URL
            original registrados — a publicação segue o workflow editorial normal.
          </p>
        </div>
      )}
    </div>
  );
}

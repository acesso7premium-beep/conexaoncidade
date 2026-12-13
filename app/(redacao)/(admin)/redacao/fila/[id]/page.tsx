import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ClipboardList, ExternalLink, Image as ImageIcon, Newspaper, Search, Share2, History } from "lucide-react";
import { getDb } from "@/lib/db";
import { articleSnapshots, editorialQueue, sources } from "@/lib/db/schema/editorial";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { CsrfInput } from "@/components/admin/csrf-input";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatDateTimePtBR } from "@/lib/format";
import type { ArticleStatus } from "@/lib/auth/permissions";
import type { ArticleInput } from "@/lib/services/article-service";
import type { AuditResult } from "@/lib/editorial/audit";

export const metadata: Metadata = { title: "Revisar item — Fila Editorial" };

export const dynamic = "force-dynamic";

/**
 * REVISÃO DE ITEM DA FILA (seções 35/33) — painéis ORIGINAL, VERSÃO
 * CONEXÃO, AUDITORIA, IMAGENS, SEO e HISTÓRICO + ações editoriais.
 */
export default async function FilaItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const session = await getSession();
  if (!session) notFound();

  const { id } = await params;
  const { erro, ok } = await searchParams;
  const db = getDb();
  if (!db) notFound();

  const item = await db.query.editorialQueue.findFirst({ where: eq(editorialQueue.id, id) });
  if (!item) notFound();

  const [snapshot, source] = await Promise.all([
    item.snapshotId
      ? db.query.articleSnapshots.findFirst({ where: eq(articleSnapshots.id, item.snapshotId) })
      : null,
    item.sourceId
      ? db.query.sources.findFirst({ where: eq(sources.id, item.sourceId) })
      : null,
  ]);

  const normalized = item.normalizedInput as Partial<ArticleInput> | null;
  const audit = item.auditResult as unknown as AuditResult | null;
  const canPublish = can(session.role, "publicar");
  const sourceMode = source?.publicationMode ?? "manual";

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-xs text-ink-faint">
        <Link href="/redacao/fila" className="font-semibold text-primary-dark hover:underline">
          ← Voltar à Fila Editorial
        </Link>
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-editorial text-2xl font-bold text-ink">Revisão do item</h1>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
          item.status === "bloqueada" || item.status === "erro"
            ? "bg-danger/15 text-danger"
            : item.status === "publicada" || item.status === "autoaprovada"
              ? "bg-success/15 text-success"
              : "bg-warning/15 text-warning"
        }`}>
          {item.status}
        </span>
        {item.articleId && (
          <Link href={`/redacao/noticias/${item.articleId}`} className="text-xs font-bold text-primary-dark hover:underline">
            Matéria vinculada →
          </Link>
        )}
      </div>

      {erro && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          {ok}
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {/* ORIGINAL */}
        <section aria-labelledby="original-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="original-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
            <ClipboardList className="size-4 text-primary" aria-hidden />
            Original (fonte)
          </h2>
          {snapshot ? (
            <div className="mt-3 space-y-2 text-sm">
              <p className="text-ink">
                <span className="font-bold">Título:</span> {snapshot.title ?? "—"}
              </p>
              <p className="text-ink-soft">
                <span className="font-bold text-ink">Data original:</span>{" "}
                {snapshot.originalPublishedAt ? formatDateTimePtBR(snapshot.originalPublishedAt) : "não localizada"}
              </p>
              <p className="text-ink-soft">
                <span className="font-bold text-ink">Capturada em:</span> {formatDateTimePtBR(snapshot.capturedAt)}
              </p>
              <p className="break-all text-xs text-ink-soft">
                <a href={snapshot.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary-dark hover:underline">
                  {snapshot.url} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </p>
              {snapshot.htmlText && (
                <div
                  className="article-content max-h-96 overflow-y-auto rounded-lg border border-line bg-surface p-4 text-xs"
                  // Conteúdo do snapshot é apenas para auditoria — sanitizado na entrada
                  dangerouslySetInnerHTML={{ __html: snapshot.htmlText }}
                />
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-faint">Sem snapshot (entrada de texto/JSON).</p>
          )}
        </section>

        {/* VERSÃO CONEXÃO */}
        <section aria-labelledby="conexao-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="conexao-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
            <Newspaper className="size-4 text-primary" aria-hidden />
            Versão Conexão (normalizada)
          </h2>
          {normalized?.title ? (
            <div className="mt-3 space-y-2 text-sm">
              <p className="font-editorial text-base font-bold text-ink">{normalized.title}</p>
              <p className="text-xs text-ink-faint">
                Slug: {normalized.slug ?? "—"} · Fonte: {normalized.fonte ?? "—"}
              </p>
              {normalized.content && (
                <div
                  className="article-content max-h-96 overflow-y-auto rounded-lg border border-line bg-surface p-4 text-xs"
                  dangerouslySetInnerHTML={{ __html: normalized.content }}
                />
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-faint">
              Versão normalizada ainda não gerada — processe o item para estruturá-la.
            </p>
          )}
        </section>
      </div>

      {/* AUDITORIA */}
      <section aria-labelledby="auditoria-titulo" className="mt-6 rounded-xl border border-line bg-background p-5 shadow-card">
        <h2 id="auditoria-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
          <ClipboardList className="size-4 text-primary" aria-hidden />
          Auditoria editorial
        </h2>
        {audit?.items?.length ? (
          <ul className="mt-3 divide-y divide-line">
            {audit.items.map((rule) => (
              <li key={rule.rule} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="text-ink">
                  {rule.rule === "Fonte" ? "Fonte" : rule.rule === "Data original" ? "Data original" : rule.rule}:{" "}
                  <span className="text-ink-soft">{rule.message}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  rule.verdict === "erro_critico"
                    ? "bg-danger/15 text-danger"
                    : rule.verdict === "alerta"
                      ? "bg-warning/15 text-warning"
                      : "bg-success/15 text-success"
                }`}>
                  {rule.verdict === "erro_critico" ? "ERRO" : rule.verdict === "alerta" ? "ALERTA" : "OK"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-faint">Auditoria ainda não executada para este item.</p>
        )}
      </section>

      {/* IMAGENS + SEO */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="imagens-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="imagens-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
            <ImageIcon className="size-4 text-primary" aria-hidden />
            Imagens detectadas
          </h2>
          {snapshot?.images && snapshot.images.length > 0 ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {snapshot.images.slice(0, 6).map((image) => (
                // eslint-disable-next-line @next/next/no-img-element -- imagens externas da fonte
                <img key={image.url} src={image.url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-lg border border-line object-cover" />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-faint">Nenhuma imagem detectada pela fonte.</p>
          )}
        </section>

        <section aria-labelledby="seo-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="seo-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
            <Search className="size-4 text-primary" aria-hidden />
            SEO e distribuição
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="text-xs font-bold uppercase text-ink-faint">Meta título</dt>
              <dd className="text-ink">{normalized?.seoMetaTitle ?? normalized?.title ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-ink-faint">Meta descrição</dt>
              <dd className="text-ink-soft">{normalized?.seoMetaDescription ?? normalized?.subtitle ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-ink-faint">Política da fonte</dt>
              <dd className="text-ink-soft">
                {source ? source.name : "—"} · {sourceMode.toUpperCase()}
              </dd>
            </div>
          </dl>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint">
            <Share2 className="size-3.5" aria-hidden />
            Distribuição (Web Story, Push, WhatsApp, Telegram) configurada após a publicação.
          </p>
        </section>
      </div>

      {/* HISTÓRICO */}
      <section aria-labelledby="historico-titulo" className="mt-6 rounded-xl border border-line bg-background p-5 shadow-card">
        <h2 id="historico-titulo" className="flex items-center gap-2 text-sm font-bold text-ink">
          <History className="size-4 text-primary" aria-hidden />
          Histórico
        </h2>
        <ul className="mt-3 space-y-1.5 text-sm text-ink-soft">
          <li>Criado em {formatDateTimePtBR(item.createdAt)} (tipo: {item.detectedType ?? item.entryType})</li>
          {item.reviewedAt && (
            <li>Revisado em {formatDateTimePtBR(item.reviewedAt)}</li>
          )}
          {item.articleId && (
            <li>
              Vinculado à matéria —{" "}
              <Link href={`/redacao/noticias/${item.articleId}`} className="font-semibold text-primary-dark hover:underline">
                abrir no editor
              </Link>
            </li>
          )}
        </ul>
      </section>

      {/* AÇÕES */}
      {!item.articleId && normalized?.title && item.status !== "publicada" && (
        <div className="mt-6 rounded-xl border border-primary/40 bg-primary-soft p-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-darker">
            Ações editoriais
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <form method="post" action={`/api/v1/admin/fila/${item.id}`}>
              <CsrfInput />
              <input type="hidden" name="acao" value="importar_rascunho" />
              <button type="submit" className="rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark">
                Criar rascunho e revisar
              </button>
            </form>
            {sourceMode !== "manual" && audit?.approved && canPublish && (
              <form method="post" action={`/api/v1/admin/fila/${item.id}`}>
                <CsrfInput />
                <input type="hidden" name="acao" value="autoaprovar" />
                <button type="submit" className="rounded-lg bg-navy px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-navy-soft">
                  Aprovar e publicar
                </button>
              </form>
            )}
            <form method="post" action={`/api/v1/admin/fila/${item.id}`}>
              <CsrfInput />
              <input type="hidden" name="acao" value="ignorar" />
              <button type="submit" className="rounded-lg border border-line bg-background px-5 py-2 text-sm font-bold text-ink-soft transition-colors hover:border-danger hover:text-danger">
                Ignorar
              </button>
            </form>
          </div>
          <p className="mt-2 text-[11px] text-ink-faint">
            Publicação manual segue o workflow editorial normal (rascunho →
            revisão → publicação). Nada é publicado sem auditoria e decisão.
          </p>
        </div>
      )}

      {item.articleId && item.articleId && (
        <p className="mt-6">
          <StatusBadge status={(item.status === "publicada" ? "publicada" : "rascunho") as ArticleStatus} />
          <span className="ml-2 text-xs text-ink-faint">— item já vinculado a uma matéria.</span>
        </p>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { Radar as RadarIcon } from "lucide-react";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, TextInput } from "@/components/admin/field";
import { getDb } from "@/lib/db";
import { radarItems, sources } from "@/lib/db/schema/editorial";
import { formatDateTimePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Radar Conexão — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Radar Conexão (seções 37–39) — fontes monitoradas + inbox editorial. */
export default async function RadarPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string; fonte?: string; status?: string }>;
}) {
  const { erro, ok, fonte, status } = await searchParams;
  const db = getDb();

  const sourceRows = db
    ? await db.query.sources.findMany({ orderBy: [sources.name] })
    : [];

  const itemStatus = status === "todos" || !status ? undefined : status;
  const itemRows = db
    ? await db.query.radarItems.findMany({
        orderBy: [desc(radarItems.detectedAt)],
        limit: 50,
      })
    : [];
  const filteredItems = itemStatus
    ? itemRows.filter((item) => item.status === itemStatus)
    : itemRows;

  const pendingCount = itemRows.filter((item) => item.status === "novo").length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-editorial text-2xl font-bold text-ink">
            <RadarIcon className="size-6 text-primary" aria-hidden />
            Radar Conexão
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            Monitoramento de fontes oficiais — novas publicações entram no inbox
            com auditoria. Fontes AUTOAPROVADAS só publicam sozinhas com
            auditoria perfeita (nunca aprovação cega).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-darker">
            {pendingCount} pendentes
          </span>
          <form method="post" action="/api/v1/admin/radar/check">
            <CsrfInput />
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
            >
              Verificar fontes agora
            </button>
          </form>
        </div>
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
      {fonte && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          Fonte cadastrada e validada — o feed foi verificado antes de salvar.
        </p>
      )}

      {/* Fontes */}
      <section aria-labelledby="fontes-titulo" className="mt-6 rounded-xl border border-line bg-background p-5 shadow-card">
        <h2 id="fontes-titulo" className="text-sm font-bold text-ink">
          Fontes monitoradas ({sourceRows.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
                <th scope="col" className="px-3 py-2 font-bold">Fonte</th>
                <th scope="col" className="px-3 py-2 font-bold">URL</th>
                <th scope="col" className="px-3 py-2 font-bold">Última verificação</th>
                <th scope="col" className="px-3 py-2 font-bold">Política</th>
                <th scope="col" className="px-3 py-2 font-bold">Status</th>
                <th scope="col" className="px-3 py-2 font-bold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sourceRows.map((source) => (
                <tr key={source.id} className="hover:bg-surface/60">
                  <td className="px-3 py-2.5 font-semibold text-ink">{source.name}</td>
                  <td className="max-w-56 truncate px-3 py-2.5 text-xs text-ink-soft">{source.url}</td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-ink-faint">
                    {source.lastCheckedAt ? formatDateTimePtBR(source.lastCheckedAt) : "—"}
                    {source.lastError && (
                      <span className="ml-1 font-semibold text-danger" title={source.lastError}>
                        ⚠
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      source.publicationMode === "autoaprovada"
                        ? "bg-success/15 text-success"
                        : source.publicationMode === "supervisionada"
                          ? "bg-info/15 text-info"
                          : "bg-surface-strong text-ink-soft"
                    }`}>
                      {source.publicationMode}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${source.isActive ? "bg-success/15 text-success" : "bg-surface-strong text-ink-faint"}`}>
                      {source.isActive ? "ativa" : "inativa"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <form method="post" action={`/api/v1/admin/radar/sources/${source.id}`} className="inline">
                      <CsrfInput />
                      <input type="hidden" name="acao" value="toggle" />
                      <button type="submit" className="text-xs font-semibold text-primary-dark hover:underline">
                        {source.isActive ? "desativar" : "ativar"}
                      </button>
                    </form>
                    <form method="post" action={`/api/v1/admin/radar/sources/${source.id}`} className="ml-2 inline">
                      <CsrfInput />
                      <input type="hidden" name="acao" value="delete" />
                      <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                        remover
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
              {sourceRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-ink-faint">
                    Nenhuma fonte cadastrada ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <form
          method="post"
          action="/api/v1/admin/radar/sources"
          className="mt-4 grid gap-3 rounded-lg border border-dashed border-line bg-surface/50 p-4 md:grid-cols-[1fr_2fr_8rem_11rem_auto]"
        >
          <CsrfInput />
          <Field label="Nome" htmlFor="source-name">
            <TextInput id="source-name" name="name" required placeholder="Prefeitura de Cotia" />
          </Field>
          <Field label="URL do feed (RSS/Atom)" htmlFor="source-url" hint="O feed é validado antes de salvar.">
            <TextInput id="source-url" name="url" required type="url" placeholder="https://exemplo.gov.br/feed" />
          </Field>
          <Field label="Frequência (min)" htmlFor="source-frequency">
            <TextInput id="source-frequency" name="frequency" type="number" min={5} max={1440} defaultValue={30} />
          </Field>
          <Field label="Política de publicação" htmlFor="source-mode" hint="AUTOAPROVADA publica sozinha apenas com auditoria perfeita (seções 43-48).">
            <select
              id="source-mode"
              name="publication_mode"
              defaultValue="manual"
              className="mt-1 block h-10 w-full rounded-lg border border-line bg-background px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
            >
              <option value="manual">MANUAL — a redação publica</option>
              <option value="supervisionada">SUPERVISIONADA — auditoria perfeita pode publicar</option>
              <option value="autoaprovada">AUTOAPROVADA — fonte oficial com auditoria perfeita</option>
            </select>
          </Field>
          <div className="flex items-end">
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
            >
              Cadastrar fonte
            </button>
          </div>
        </form>
      </section>

      {/* Inbox */}
      <section aria-labelledby="inbox-titulo" className="mt-6 rounded-xl border border-line bg-background p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="inbox-titulo" className="text-sm font-bold text-ink">
            Inbox editorial
          </h2>
          <div className="flex gap-1.5" aria-label="Filtrar detecções">
            {[
              { value: "", label: "Todas" },
              { value: "novo", label: "Novas" },
              { value: "importado", label: "Importadas" },
              { value: "ignorado", label: "Ignoradas" },
            ].map((filter) => (
              <Link
                key={filter.value}
                href={`/redacao/radar${filter.value ? `?status=${filter.value}` : ""}`}
                className={`rounded-full px-3 py-1 text-xs font-bold ${(!filter.value && !status) || status === filter.value ? "bg-primary text-white" : "bg-surface text-ink-soft hover:bg-surface-strong"}`}
              >
                {filter.label}
              </Link>
            ))}
          </div>
        </div>

        <ul className="mt-3 divide-y divide-line">
          {filteredItems.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${item.status === "novo" ? "bg-primary text-white" : item.status === "importado" ? "bg-success/15 text-success" : "bg-surface-strong text-ink-faint"}`}>
                    {item.status}
                  </span>
                  {item.duplicateOfArticleId && (
                    <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">
                      possível duplicidade
                    </span>
                  )}
                  <time dateTime={item.detectedAt.toISOString()} className="text-[11px] tabular-nums text-ink-faint">
                    {formatDateTimePtBR(item.detectedAt)}
                  </time>
                </div>
                <Link
                  href={`/redacao/radar/${item.id}`}
                  className="mt-1 block line-clamp-2 text-sm font-semibold leading-snug text-ink hover:text-primary-dark hover:underline"
                >
                  {item.title}
                </Link>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link
                  href={`/redacao/radar/${item.id}`}
                  className="rounded-lg border border-line bg-background px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:border-primary hover:text-primary-dark"
                >
                  Analisar
                </Link>
                {item.status === "novo" && (
                  <form method="post" action={`/api/v1/admin/radar/items/${item.id}`}>
                    <CsrfInput />
                    <input type="hidden" name="acao" value="ignorar" />
                    <button type="submit" className="rounded-lg border border-line bg-background px-3 py-1.5 text-xs font-bold text-ink-soft transition-colors hover:border-danger hover:text-danger">
                      Ignorar
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
          {filteredItems.length === 0 && (
            <li className="py-10 text-center text-sm text-ink-faint">
              Nenhuma detecção no momento. Clique em &quot;Verificar fontes agora&quot; para
              buscar novas publicações.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}

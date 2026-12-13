import type { Metadata } from "next";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { adCampaigns } from "@/lib/db/schema/business";
import { media } from "@/lib/db/schema/media";
import { categories, cities as citiesTable } from "@/lib/db/schema/taxonomy";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput } from "@/components/admin/field";
import { cities } from "@/lib/config";
import { isHistoricallyClassified } from "@/lib/editorial/visibility";
import { ACERVO_STATUSES, type ArticleStatus } from "@/lib/editorial/admin";

export const metadata: Metadata = { title: "Conexão Acervo" };
export const dynamic = "force-dynamic";

/**
 * PRT 009 — CONEXÃO ACERVO (FASE D + K).
 * Biblioteca administrativa centralizada: acervo editorial (todos os
 * status, busca, operações em lote, republicação/restauração sem restrição
 * temporal, classificação histórica derivada), resumo do acervo
 * publicitário (gerido na biblioteca de campanhas) e mídia com
 * identificação de duplicidades por SHA-256.
 */

const STATUS_TONE: Record<ArticleStatus, string> = {
  publicada: "bg-success/15 text-success",
  atualizada: "bg-success/15 text-success",
  republicada: "bg-warning/15 text-warning",
  restaurada: "bg-warning/15 text-warning",
  agendada: "bg-info/15 text-info",
  aprovada: "bg-info/15 text-info",
  em_revisao: "bg-info/15 text-info",
  em_redacao: "bg-surface-strong text-ink-soft",
  em_apuracao: "bg-surface-strong text-ink-soft",
  rascunho: "bg-surface-strong text-ink-faint",
  pausada: "bg-surface-strong text-ink-soft",
  encerrada: "bg-surface-strong text-ink-faint",
  arquivada: "bg-surface-strong text-ink-faint",
};

const STATUS_LABEL: Record<ArticleStatus, string> = {
  publicada: "Publicada",
  atualizada: "Atualizada",
  republicada: "Republicada",
  restaurada: "Restaurada",
  agendada: "Agendada",
  aprovada: "Aprovada",
  em_revisao: "Em revisão",
  em_redacao: "Em redação",
  em_apuracao: "Em apuração",
  rascunho: "Rascunho",
  pausada: "Pausada",
  encerrada: "Encerrada",
  arquivada: "Arquivada",
};

function formatDate(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function toLocalInput(d: Date | null): string {
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type SearchParams = Promise<{
  aba?: string;
  q?: string;
  status?: string;
  municipio?: string;
  de?: string;
  ate?: string;
  erro?: string;
  ok?: string;
}>;

export default async function AcervoPage({ searchParams }: { searchParams: SearchParams }) {
  const { aba = "editorial", q, status, municipio, de, ate, erro, ok } = await searchParams;
  const db = getDb();

  // ── EDITORIAL ──────────────────────────────────────────────
  const conditions = [];
  if (q) {
    const like = `%${q}%`;
    conditions.push(or(ilike(articles.title, like), sql`${articles.slug} ILIKE ${like}`)!);
  }
  if (status && ACERVO_STATUSES.includes(status as ArticleStatus)) {
    conditions.push(sql`${articles.status} = ${status}`);
  }
  if (municipio) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM cities c WHERE c.id = ${articles.cityId} AND c.slug = ${municipio})`
    );
  }
  const parseBound = (v?: string): Date | null => {
    if (!v) return null;
    const d = new Date(`${v}T00:00:00-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const deDate = parseBound(de);
  const ateDate = parseBound(ate);
  if (deDate) conditions.push(sql`(${articles.publishedAt} IS NULL OR ${articles.publishedAt} >= ${deDate.toISOString()})`);
  if (ateDate) conditions.push(sql`(${articles.publishedAt} IS NULL OR ${articles.publishedAt} <= ${ateDate.toISOString()})`);

  const rows = db
    ? await db.query.articles.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        orderBy: [desc(articles.publishedAt), desc(articles.updatedAt)],
        limit: 60,
        with: { category: true, city: true },
      })
    : [];
  const allCategories = db
    ? await db.query.categories.findMany({ orderBy: [categories.name] })
    : [];
  const allCities = db ? await db.query.cities.findMany({ orderBy: [citiesTable.name] }) : [];
  const campaignCounts = db
    ? await db
        .select({
          total: sql<number>`count(*)::int`,
          restauradas: sql<number>`count(*) FILTER (WHERE ${adCampaigns.status} = 'restaurada')::int`,
          galeria: sql<number>`count(*) FILTER (WHERE ${adCampaigns.galleryVisible})::int`,
          fixadas: sql<number>`count(*) FILTER (WHERE ${adCampaigns.isPinned})::int`,
        })
        .from(adCampaigns)
    : [];
  const mediaRows = db
    ? await db.query.media.findMany({ orderBy: [desc(media.createdAt)], limit: 100 })
    : [];
  const dupGroups = db
    ? await db
        .select({
          hash: media.hash,
          count: sql<number>`count(*)::int`,
        })
        .from(media)
        .where(sql`${media.hash} IS NOT NULL`)
        .groupBy(media.hash)
        .having(sql`count(*) > 1`)
        .orderBy(desc(sql`count(*)`))
        .limit(15)
    : [];

  const cityName = new Map(allCities.map((c) => [c.id, c.name]));
  const catName = new Map(allCategories.map((c) => [c.id, c.name]));
  const cam = campaignCounts[0] ?? { total: 0, restauradas: 0, galeria: 0, fixadas: 0 };

  const tab = (name: string, label: string) => (
    <a
      href={`/redacao/acervo?aba=${name}`}
      className={`rounded-lg px-4 py-2 text-sm font-bold ${aba === name ? "bg-primary text-white" : "border border-line text-ink-soft hover:bg-surface"}`}
      aria-current={aba === name ? "page" : undefined}
    >
      {label}
    </a>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Conexão Acervo</h1>
        <span className="text-xs font-semibold text-ink-soft">gestão centralizada · editorial + publicitário + mídia</span>
      </div>
      {erro && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {ok && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{ok}</p>}

      <nav className="mt-5 flex flex-wrap gap-2" aria-label="Seções do acervo">
        {tab("editorial", "Acervo editorial")}
        {tab("publicitario", "Acervo publicitário")}
        {tab("midia", "Mídia")}
      </nav>

      {aba === "publicitario" && (
        <div className="mt-6 space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            {[
              ["Campanhas", cam.total],
              ["Restauradas", cam.restauradas],
              ["Na galeria pública", cam.galeria],
              ["Fixadas em posição", cam.fixadas],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-background p-4 shadow-card">
                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">{label}</p>
                <p className="mt-1 font-editorial text-3xl font-bold text-ink">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-ink-soft">
            A gestão completa do acervo publicitário (todos os status, busca por
            anunciante/título/período/município/situação, restauração, fixação,
            galeria, duplicação e janelas de exibição) fica na{" "}
            <a className="font-bold text-primary underline" href="/redacao/ads/campanhas">
              Biblioteca publicitária
            </a>{" "}
            — mantida como fonte única para não duplicar telas.
          </p>
        </div>
      )}

      {aba === "midia" && (
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-line bg-background p-4 shadow-card">
            <h2 className="font-bold text-ink">Duplicidades por SHA-256</h2>
            <p className="text-xs text-ink-faint">
              Arquivos com o mesmo hash (conteúdo idêntico) — preservados sem cópias desnecessárias em disco.
            </p>
            {dupGroups.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">Nenhuma duplicidade registrada.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {dupGroups.map((g) => (
                  <li key={g.hash} className="font-mono text-xs text-ink-soft">
                    {g.hash?.slice(0, 16)}… — {g.count} cópias
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="overflow-x-auto rounded-xl border border-line bg-background shadow-card">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
                  <th className="px-4 py-3 font-bold">Arquivo</th>
                  <th className="px-4 py-3 font-bold">Tipo</th>
                  <th className="px-4 py-3 font-bold">Dimensões</th>
                  <th className="px-4 py-3 font-bold">SHA-256</th>
                  <th className="px-4 py-3 font-bold">Registrado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {mediaRows.map((m) => (
                  <tr key={m.id} className="hover:bg-surface/60">
                    <td className="px-4 py-2.5 max-w-xs truncate text-xs text-ink">
                      {m.storageKey ?? m.originalUrl ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-soft">{m.mimeType ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-ink-soft">
                      {m.width && m.height ? `${m.width}×${m.height}` : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-ink-faint">
                      {m.hash ? `${m.hash.slice(0, 20)}…` : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-soft">{formatDate(m.createdAt)}</td>
                  </tr>
                ))}
                {mediaRows.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-faint">Nenhum arquivo de mídia registrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {aba === "editorial" && (
        <div className="mt-6 space-y-4">
          {/* BUSCA */}
          <form method="get" action="/redacao/acervo" className="grid gap-3 rounded-xl border border-line bg-background p-4 shadow-card md:grid-cols-6">
            <input type="hidden" name="aba" value="editorial" />
            <Field label="Título" htmlFor="acervo-q" className="md:col-span-2">
              <TextInput id="acervo-q" name="q" defaultValue={q ?? ""} placeholder="busca por título…" />
            </Field>
            <Field label="Situação" htmlFor="acervo-status">
              <SelectInput id="acervo-status" name="status" defaultValue={status ?? ""}>
                <option value="">Todas</option>
                {ACERVO_STATUSES.map((s) => (
                  <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Município" htmlFor="acervo-municipio">
              <SelectInput id="acervo-municipio" name="municipio" defaultValue={municipio ?? ""}>
                <option value="">Todos</option>
                {allCities.map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="De" htmlFor="acervo-de">
              <TextInput id="acervo-de" name="de" type="date" defaultValue={de ?? ""} />
            </Field>
            <Field label="Até" htmlFor="acervo-ate">
              <TextInput id="acervo-ate" name="ate" type="date" defaultValue={ate ?? ""} />
            </Field>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">Buscar</button>
              <a href="/redacao/acervo?aba=editorial" className="rounded-lg border border-line px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface">Limpar</a>
            </div>
          </form>

          {/* LOTE — ações de status/destaque */}
          <form id="lote-actions" method="post" action="/api/v1/admin/editorial/articles/lote" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-background px-4 py-3 shadow-card">
            <CsrfInput />
            <span className="text-xs font-bold uppercase tracking-wide text-ink-soft">Ações em lote (marcados):</span>
            <SelectInput id="lote-action" name="action" defaultValue="republicar" className="w-auto">
              <option value="republicar">Republicar</option>
              <option value="restaurar">Restaurar</option>
              <option value="pausar">Pausar</option>
              <option value="arquivar">Arquivar</option>
              <option value="encerrar">Encerrar</option>
              <option value="fixar_home">Fixar na home</option>
              <option value="remover_destaque">Remover destaque</option>
            </SelectInput>
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
              Aplicar aos selecionados
            </button>
            <span className="text-[11px] text-ink-faint">máx. 50 por lote · toda operação é auditada</span>
          </form>

          {/* LOTE — alteração de município/categoria/janela */}
          <form id="lote-campos" method="post" action="/api/v1/admin/editorial/articles/lote" className="grid gap-3 rounded-xl border border-line bg-background px-4 py-3 shadow-card md:grid-cols-6">
            <CsrfInput />
            <Field label="Alterar município (lote)" htmlFor="lote-city">
              <SelectInput id="lote-city" name="city_id" defaultValue="">
                <option value="">— manter —</option>
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Alterar categoria (lote)" htmlFor="lote-cat">
              <SelectInput id="lote-cat" name="category_id" defaultValue="">
                <option value="">— manter —</option>
                {allCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Janela — início" htmlFor="lote-dstart" hint="vazio = mantém">
              <TextInput id="lote-dstart" name="display_starts_at" type="datetime-local" />
            </Field>
            <Field label="Janela — término" htmlFor="lote-dend" hint="vazio = sem prazo">
              <TextInput id="lote-dend" name="display_ends_at" type="datetime-local" />
            </Field>
            <div className="flex items-end gap-2 md:col-span-2">
              <button type="submit" className="rounded-lg border border-primary px-4 py-2.5 text-sm font-bold text-primary hover:bg-surface">
                Aplicar campo aos selecionados
              </button>
            </div>
          </form>

          {/* TABELA */}
          <div className="overflow-x-auto rounded-xl border border-line bg-background shadow-card">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
                  <th className="w-8 px-2 py-3 font-bold">#</th>
                  <th className="px-4 py-3 font-bold">Conteúdo</th>
                  <th className="px-4 py-3 font-bold">Situação</th>
                  <th className="px-4 py-3 font-bold">Publicado (original)</th>
                  <th className="px-4 py-3 font-bold">Republicado</th>
                  <th className="px-4 py-3 font-bold">Janela</th>
                  <th className="px-4 py-3 font-bold">Município</th>
                  <th className="px-4 py-3 font-bold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((a) => {
                  const historic = isHistoricallyClassified(a.publishedAt);
                  return (
                    <tr key={a.id} className="align-top hover:bg-surface/60">
                      <td className="px-2 py-3">
                        <input type="checkbox" name="ids" value={a.id} form="lote-actions" className="size-4 accent-[#f97316]" />
                        <input type="checkbox" name="ids" value={a.id} form="lote-campos" className="size-4 accent-[#f97316]" />
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-ink">{a.chapeu ? `${a.chapeu} · ` : ""}{a.title}</p>
                        <p className="text-[11px] text-ink-faint">
                          {a.categoryId ? catName.get(a.categoryId) ?? "—" : "—"}
                          {historic ? " · histórica" : ""}
                          {a.destaque !== "none" ? ` · destaque: ${a.destaque}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_TONE[a.status] ?? "bg-surface-strong text-ink-soft"}`}>
                          {STATUS_LABEL[a.status] ?? a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">{formatDate(a.publishedAt)}</td>
                      <td className="px-4 py-3 text-xs text-ink-soft">{formatDate(a.republishedAt)}</td>
                      <td className="px-4 py-3 text-xs text-ink-soft">
                        {a.displayStartsAt
                          ? `${formatDate(a.displayStartsAt)} → ${a.displayEndsAt ? formatDate(a.displayEndsAt) : "sem prazo"}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">{a.cityId ? cityName.get(a.cityId) ?? "—" : "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`}>
                            <CsrfInput />
                            <input type="hidden" name="action" value="republicar" />
                            <button type="submit" className="rounded-md bg-warning/15 px-2 py-1 text-[11px] font-bold text-warning hover:bg-warning/25">
                              Republicar
                            </button>
                          </form>
                          {a.status === "arquivada" || a.status === "encerrada" || a.status === "pausada" ? (
                            <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`}>
                              <CsrfInput />
                              <input type="hidden" name="action" value="restaurar" />
                              <button type="submit" className="rounded-md bg-success/15 px-2 py-1 text-[11px] font-bold text-success hover:bg-success/25">
                                Restaurar
                              </button>
                            </form>
                          ) : (
                            <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`}>
                              <CsrfInput />
                              <input type="hidden" name="action" value="pausar" />
                              <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">
                                Pausar
                              </button>
                            </form>
                          )}
                          <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`}>
                            <CsrfInput />
                            <input type="hidden" name="action" value="arquivar" />
                            <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-faint hover:bg-surface">
                              Arquivar
                            </button>
                          </form>
                          <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`}>
                            <CsrfInput />
                            <input type="hidden" name="action" value={a.destaque === "home" ? "remover_destaque" : "fixar_home"} />
                            <button type="submit" className="rounded-md bg-info/15 px-2 py-1 text-[11px] font-bold text-info hover:bg-info/25">
                              {a.destaque === "home" ? "Desafixar" : "Fixar home"}
                            </button>
                          </form>
                          <details className="inline-block">
                            <summary className="cursor-pointer rounded-md border border-line px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">
                              Editar
                            </summary>
                            <div className="mt-1 w-80 rounded-lg border border-line bg-surface p-3 shadow-card">
                              <form method="post" action={`/api/v1/admin/editorial/articles/${a.id}`} className="space-y-2">
                                <CsrfInput />
                                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Situação</p>
                                <SelectInput id={`st-${a.id}`} name="status" defaultValue={a.status}>
                                  {ACERVO_STATUSES.map((s) => (
                                    <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                                  ))}
                                </SelectInput>
                                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Data original da publicação (alteração explícita e auditada)</p>
                                <TextInput id={`pub-${a.id}`} name="published_at" type="datetime-local" defaultValue={toLocalInput(a.publishedAt)} />
                                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Janela de exibição (término vazio = sem prazo)</p>
                                <div className="grid grid-cols-2 gap-2">
                                  <TextInput id={`dstart-${a.id}`} name="display_starts_at" type="datetime-local" defaultValue={toLocalInput(a.displayStartsAt)} />
                                  <TextInput id={`dend-${a.id}`} name="display_ends_at" type="datetime-local" defaultValue={toLocalInput(a.displayEndsAt)} />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <SelectInput id={`cat-${a.id}`} name="category_id" defaultValue={a.categoryId ?? ""}>
                                    <option value="">— categoria —</option>
                                    {allCategories.map((c) => (
                                      <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                  </SelectInput>
                                  <SelectInput id={`city-${a.id}`} name="city_id" defaultValue={a.cityId ?? ""}>
                                    <option value="">— município —</option>
                                    {allCities.map((c) => (
                                      <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                  </SelectInput>
                                </div>
                                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">EM RESUMO — AEO (uma linha por ponto, máx. 5)</p>
                                <textarea id={`sum-${a.id}`} name="summary_points" rows={3}
                                  defaultValue={(a.summaryPoints ?? []).join("\n")}
                                  className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
                                <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Meta título / meta descrição (SEO)</p>
                                <TextInput id={`mt-${a.id}`} name="seo_meta_titulo" defaultValue={a.seoMetaTitle ?? ""} />
                                <TextInput id={`md-${a.id}`} name="seo_meta_descricao" defaultValue={a.seoMetaDescription ?? ""} />
                                <SelectInput id={`dest-${a.id}`} name="destaque" defaultValue={a.destaque}>
                                  <option value="none">Sem destaque</option>
                                  <option value="home">Fixada na home</option>
                                  <option value="featured">Destaque</option>
                                  <option value="urgent">Urgente</option>
                                </SelectInput>
                                <button type="submit" className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                                  Salvar
                                </button>
                              </form>
                            </div>
                          </details>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-ink-faint">Nenhum conteúdo encontrado.</td></tr>
                )}
              </tbody>
            </table>
            <p className="px-4 py-2 text-[11px] text-ink-faint">
              Exibindo até 60 conteúdos (mais recentes primeiro). Classificação "histórica" é derivada da data original — a data nunca é alterada.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

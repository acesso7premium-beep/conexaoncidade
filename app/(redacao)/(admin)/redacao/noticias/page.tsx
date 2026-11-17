import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/admin/status-badge";
import { NatureBadge } from "@/components/admin/nature-badge";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { listArticlesAdmin } from "@/lib/services/article-service";
import { getSeoDiagnosticCounts } from "@/lib/seo/diagnostic";
import { getDb } from "@/lib/db";
import { formatDatePtBR } from "@/lib/format";
import type { ArticleStatus } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Notícias — Redação Conexão" };

export const dynamic = "force-dynamic";

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos os status" },
  { value: "rascunho", label: "Rascunho" },
  { value: "em_revisao", label: "Em revisão" },
  { value: "aprovada", label: "Aprovada" },
  { value: "agendada", label: "Agendada" },
  { value: "publicada", label: "Publicada" },
  { value: "atualizada", label: "Atualizada" },
  { value: "arquivada", label: "Arquivada" },
];

/** Lista de notícias com filtro de status e busca. */
export default async function NoticiasListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string; q?: string; seo?: string }>;
}) {
  const { page: pageParam, status, q, seo } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const result = await listArticlesAdmin({
    page,
    limit: 20,
    status,
    q,
    seoPendente: seo === "pendente",
  });

  // PRT 023 §5 — diagnóstico real do acervo publicado (sem métricas inventadas).
  const db = getDb();
  const diagnostico =
    !q && db ? await getSeoDiagnosticCounts(db).catch(() => null) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl font-bold text-ink">Notícias</h1>
        <Link
          href="/redacao/noticias/nova"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          + Nova notícia
        </Link>
      </div>

      {diagnostico && (
        <div className="mt-4 rounded-xl border border-line bg-surface/60 p-4">
          <h2 className="text-sm font-bold text-ink">
            Diagnóstico SEO do acervo publicado ({diagnostico.publicadas} matérias)
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-background px-3 py-1 font-semibold text-ink-soft">
              {diagnostico.seoTituloPendente} sem título SEO
            </span>
            <span className="rounded-full bg-background px-3 py-1 font-semibold text-ink-soft">
              {diagnostico.seoDescricaoPendente} sem meta descrição
            </span>
            <span className="rounded-full bg-background px-3 py-1 font-semibold text-ink-soft">
              {diagnostico.resumoPendente} sem EM RESUMO
            </span>
            <span className="rounded-full bg-background px-3 py-1 font-semibold text-ink-soft">
              {diagnostico.altPendente} sem alt da imagem
            </span>
            <Link
              href="/redacao/noticias?status=publicada&seo=pendente"
              className="rounded-full bg-primary px-3 py-1 font-bold text-white transition-colors hover:bg-primary-dark"
            >
              Ver pendências
            </Link>
          </div>
          <p className="mt-2 text-[11px] text-ink-faint">
            Campos preenchíveis pelo otimizador determinístico (PRT 023) — contagens reais,
            sem pontuações oficiais de buscador.
          </p>
        </div>
      )}

      <form method="get" action="/redacao/noticias" className="mt-4 flex flex-wrap gap-2">
        <select
          name="status"
          defaultValue={status ?? ""}
          className="h-10 rounded-lg border border-line bg-background px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
        >
          {STATUS_FILTERS.map((filter) => (
            <option key={filter.value} value={filter.value}>
              {filter.label}
            </option>
          ))}
        </select>
        <select
          name="seo"
          defaultValue={seo ?? ""}
          className="h-10 rounded-lg border border-line bg-background px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
        >
          <option value="">SEO: todos</option>
          <option value="pendente">SEO: com pendências</option>
        </select>
        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Buscar por título ou slug..."
          aria-label="Buscar notícias"
          className="h-10 min-w-48 flex-1 rounded-lg border border-line bg-background px-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
        />
        <button
          type="submit"
          className="h-10 rounded-lg border border-line bg-background px-4 text-sm font-semibold text-ink transition-colors hover:border-primary hover:text-primary-dark"
        >
          Filtrar
        </button>
      </form>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-4 py-3 font-bold">Título</th>
              <th scope="col" className="px-4 py-3 font-bold">SEO</th>
              <th scope="col" className="px-4 py-3 font-bold">Status</th>
              <th scope="col" className="px-4 py-3 font-bold">Natureza</th>
              <th scope="col" className="px-4 py-3 font-bold">Editoria</th>
              <th scope="col" className="px-4 py-3 font-bold">Cidade</th>
              <th scope="col" className="px-4 py-3 font-bold">Atualizada</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {result.items.map((article) => (
              <tr key={article.id} className="transition-colors hover:bg-surface/60">
                <td className="px-4 py-3">
                  <Link
                    href={`/redacao/noticias/${article.id}`}
                    className="line-clamp-1 font-semibold text-ink hover:text-primary-dark hover:underline"
                  >
                    {article.title}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {article.seoPendente ? (
                    <Badge variant="warning" size="sm">Pendente</Badge>
                  ) : (
                    <Badge variant="success" size="sm">OK</Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={article.status as ArticleStatus} />
                </td>
                <td className="px-4 py-3">
                  <NatureBadge nature={article.nature} />
                </td>
                <td className="px-4 py-3 text-ink-soft">{article.category?.name ?? "—"}</td>
                <td className="px-4 py-3 text-ink-soft">{article.city?.name ?? "—"}</td>
                <td className="px-4 py-3 text-xs tabular-nums text-ink-faint">
                  {formatDatePtBR(article.updatedAt ?? article.publishedAt)}
                </td>
              </tr>
            ))}
            {result.items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-ink-faint">
                  Nenhuma notícia encontrada com os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={page}
        totalPages={result.pages}
        hrefBuilder={(p) =>
          `/redacao/noticias?page=${p}${status ? `&status=${status}` : ""}${seo ? `&seo=${seo}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`
        }
        className="mt-6"
      />
    </div>
  );
}

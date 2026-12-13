import type { Metadata } from "next";
import { and, desc, isNull, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { siteConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Auditoria SEO — Visibility Engine" };
export const dynamic = "force-dynamic";

/**
 * PRT 016 B04 — CENTRAL DE CORREÇÕES SEO EM LOTE (versão lean, real).
 * Auditoria por URL elegível: sem meta descrição, sem meta título, sem
 * EM RESUMO (AEO), sem alt na imagem de capa. Exportação CSV. Correções
 * assistidas via edição no Acervo (aprovação humana — nenhuma reescrita
 * automática de conteúdo). Nada é alterado nesta página.
 */

export default async function SeoAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const rows = await db.query.articles.findMany({
    where: and(
      articleVisibilitySql(new Date().toISOString()),
      or(
        isNull(articles.seoMetaDescription),
        isNull(articles.summaryPoints),
        isNull(articles.imageAlt)
      )!
    ),
    orderBy: [desc(articles.publishedAt)],
    limit: 300,
    columns: {
      id: true,
      slug: true,
      title: true,
      seoMetaTitle: true,
      seoMetaDescription: true,
      summaryPoints: true,
      imageAlt: true,
      updatedAt: true,
    },
  });

  const issues = rows.map((a) => ({
    slug: a.slug,
    title: a.title,
    sem_meta_descricao: !a.seoMetaDescription,
    sem_em_resumo: !a.summaryPoints || a.summaryPoints.length === 0,
    sem_alt_imagem: !a.imageAlt,
    url: `${siteConfig.url}/noticia/${a.slug}`,
  }));

  const counts = {
    total: issues.length,
    sem_meta: issues.filter((i) => i.sem_meta_descricao).length,
    sem_resumo: issues.filter((i) => i.sem_em_resumo).length,
    sem_alt: issues.filter((i) => i.sem_alt_imagem).length,
  };

  const title = q ? issues.filter((i) => i.title.toLowerCase().includes(q.toLowerCase())) : issues;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Auditoria SEO (em lote)</h1>
        <a href="/redacao/visibility/seo/csv" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
          Exportar CSV
        </a>
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        {counts.total} URLs elegíveis com pendência · {counts.sem_meta} sem meta descrição · {counts.sem_resumo} sem EM RESUMO (AEO) · {counts.sem_alt} sem alt na capa.
        Correções assistidas na edição do <a className="underline" href="/redacao/acervo">Acervo</a> — nenhuma reescrita automática.
      </p>

      <form method="get" action="/redacao/visibility/seo" className="mt-4 flex gap-2">
        <input name="q" defaultValue={q ?? ""} placeholder="filtrar por título…" className="block w-72 rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
        <button type="submit" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-surface">Filtrar</button>
      </form>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Título</th>
              <th className="px-4 py-3 font-bold">Meta descrição</th>
              <th className="px-4 py-3 font-bold">EM RESUMO (AEO)</th>
              <th className="px-4 py-3 font-bold">Alt da capa</th>
              <th className="px-4 py-3 font-bold">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {title.map((i) => (
              <tr key={i.slug} className="hover:bg-surface/60">
                <td className="px-4 py-2.5 max-w-sm text-xs text-ink">{i.title}</td>
                <td className="px-4 py-2.5 text-xs">{i.sem_meta_descricao ? <span className="font-bold text-warning">faltando</span> : <span className="text-success">ok</span>}</td>
                <td className="px-4 py-2.5 text-xs">{i.sem_em_resumo ? <span className="font-bold text-warning">faltando</span> : <span className="text-success">ok</span>}</td>
                <td className="px-4 py-2.5 text-xs">{i.sem_alt_imagem ? <span className="font-bold text-warning">faltando</span> : <span className="text-success">ok</span>}</td>
                <td className="px-4 py-2.5 text-xs">
                  <a className="font-semibold text-primary underline" href={`/redacao/acervo?q=${encodeURIComponent(i.title.slice(0, 40))}`}>editar no acervo</a>
                </td>
              </tr>
            ))}
            {title.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-ink-faint">Nenhuma pendência no filtro atual.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

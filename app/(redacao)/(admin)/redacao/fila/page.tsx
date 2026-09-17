import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { Inbox } from "lucide-react";
import { getDb } from "@/lib/db";
import { editorialQueue, sources } from "@/lib/db/schema/editorial";
import { formatDateTimePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Fila Editorial — Redação Conexão" };

export const dynamic = "force-dynamic";

const STATUS_FILTERS = [
  { value: "", label: "Todas" },
  { value: "aguardando_revisao", label: "Aguardando revisão" },
  { value: "bloqueada", label: "Bloqueadas" },
  { value: "autoaprovada", label: "Autoaprovadas" },
  { value: "publicada", label: "Publicadas" },
  { value: "erro", label: "Com erro" },
  { value: "ignorada", label: "Ignoradas" },
];

export const STATUS_LABELS: Record<string, string> = {
  nova: "Nova",
  capturando: "Capturando",
  processando: "Processando",
  auditando: "Auditando",
  aguardando_revisao: "Aguardando revisão",
  bloqueada: "Bloqueada",
  aprovada: "Aprovada",
  autoaprovada: "Autoaprovada",
  agendada: "Agendada",
  publicada: "Publicada",
  erro: "Erro",
  ignorada: "Ignorada",
};

/** FILA EDITORIAL (seções 33/34) — tudo que aguarda, processa ou falhou. */
export default async function FilaEditorialPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const db = getDb();

  const items = db
    ? await db.query.editorialQueue.findMany({
        orderBy: [desc(editorialQueue.createdAt)],
        limit: 100,
      })
    : [];
  const filtered = status ? items.filter((item) => item.status === status) : items;

  const sourceById = new Map(
    (db ? await db.query.sources.findMany() : []).map((source) => [source.id, source])
  );

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="flex items-center gap-2 font-editorial text-2xl font-bold text-ink">
        <Inbox className="size-6 text-primary" aria-hidden />
        Fila Editorial
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        Tudo que entra no pipeline — aguardando, processando, revisando,
        bloqueado, aprovado, agendado ou publicado.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" aria-label="Filtrar por status">
        {STATUS_FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={`/redacao/fila${filter.value ? `?status=${filter.value}` : ""}`}
            aria-current={status === filter.value ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status === filter.value
                ? "bg-primary text-white"
                : "bg-surface text-ink-soft hover:bg-surface-strong"
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-4 py-3 font-bold">Status</th>
              <th scope="col" className="px-4 py-3 font-bold">Fonte</th>
              <th scope="col" className="px-4 py-3 font-bold">Título</th>
              <th scope="col" className="px-4 py-3 font-bold">Tipo</th>
              <th scope="col" className="px-4 py-3 font-bold">Capturada em</th>
              <th scope="col" className="px-4 py-3 font-bold">Auditoria</th>
              <th scope="col" className="px-4 py-3 font-bold">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.map((item) => {
              const audit = item.auditResult as { criticalCount?: number; alertCount?: number } | null;
              const source = item.sourceId ? sourceById.get(item.sourceId) : null;
              return (
                <tr key={item.id} className="hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      item.status === "bloqueada" || item.status === "erro"
                        ? "bg-danger/15 text-danger"
                        : item.status === "publicada" || item.status === "autoaprovada"
                          ? "bg-success/15 text-success"
                          : item.status === "aguardando_revisao"
                            ? "bg-warning/15 text-warning"
                            : "bg-surface-strong text-ink-soft"
                    }`}>
                      {STATUS_LABELS[item.status] ?? item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{source?.name ?? "—"}</td>
                  <td className="max-w-64 truncate px-4 py-3 font-semibold text-ink">
                    {item.title ?? "Sem título"}
                  </td>
                  <td className="px-4 py-3 text-xs uppercase text-ink-faint">{item.detectedType ?? item.entryType}</td>
                  <td className="px-4 py-3 text-xs tabular-nums text-ink-faint">
                    {formatDateTimePtBR(item.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    {audit ? (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        audit.criticalCount ? "bg-danger/15 text-danger" : audit.alertCount ? "bg-warning/15 text-warning" : "bg-success/15 text-success"
                      }`}>
                        {audit.criticalCount ? `${audit.criticalCount} crítico(s)` : audit.alertCount ? `${audit.alertCount} alerta(s)` : "perfeita"}
                      </span>
                    ) : (
                      <span className="text-xs text-ink-faint">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/redacao/fila/${item.id}`}
                      className="text-xs font-bold text-primary-dark hover:underline"
                    >
                      Revisar
                    </Link>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-ink-faint">
                  Nenhum item na fila com este filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

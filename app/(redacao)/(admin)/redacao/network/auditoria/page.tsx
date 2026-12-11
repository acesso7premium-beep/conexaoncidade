import type { Metadata } from "next";
import { listAuditEvents } from "@/lib/network/central";

export const metadata: Metadata = { title: "Auditoria — Central Conexão Network" };
export const dynamic = "force-dynamic";

export default async function AuditoriaPage() {
  const rows = await listAuditEvents(100);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Auditoria da rede</h1>
        <p className="mt-1 text-sm text-ink-soft">Últimos 100 eventos reais registrados na Central/API.</p>
      </header>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-2">Quando</th>
              <th className="px-4 py-2">Ator</th>
              <th className="px-4 py-2">Recurso</th>
              <th className="px-4 py-2">Ação</th>
              <th className="px-4 py-2">Origem</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink-soft">
                  Nenhum evento de auditoria ainda.
                </td>
              </tr>
            )}
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="px-4 py-2 text-ink-soft">{new Date(e.createdAt).toLocaleString("pt-BR")}</td>
                <td className="px-4 py-2 text-ink-soft">{e.actorUserId ?? "sistema"}</td>
                <td className="px-4 py-2 font-semibold text-ink">{e.resource}</td>
                <td className="px-4 py-2 text-ink-soft">{e.action}</td>
                <td className="px-4 py-2 text-ink-soft">{e.origin ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

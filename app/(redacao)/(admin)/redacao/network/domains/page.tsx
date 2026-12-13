import type { Metadata } from "next";
import { listDomainsAdmin } from "@/lib/network/central";

export const metadata: Metadata = { title: "Domínios — Central Conexão Network" };
export const dynamic = "force-dynamic";

export default async function DomainsPage() {
  const rows = await listDomainsAdmin();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Domínios</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Somente domínios <strong>verificado/ativo</strong> resolvem tenant no proxy (anti domain-takeover).
        </p>
      </header>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-2">Host</th>
              <th className="px-4 py-2">Tipo</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Tenant</th>
              <th className="px-4 py-2">Verificado em</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink-soft">
                  Nenhum domínio cadastrado.
                </td>
              </tr>
            )}
            {rows.map((d) => (
              <tr key={d.id} className="border-t border-line">
                <td className="px-4 py-2 font-semibold text-ink">{d.host}</td>
                <td className="px-4 py-2 text-ink-soft">{d.kind}</td>
                <td className="px-4 py-2 text-ink-soft">{d.status}</td>
                <td className="px-4 py-2 text-ink-soft">{d.tenantId ?? "—"}</td>
                <td className="px-4 py-2 text-ink-soft">
                  {d.verifiedAt ? new Date(d.verifiedAt).toLocaleDateString("pt-BR") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

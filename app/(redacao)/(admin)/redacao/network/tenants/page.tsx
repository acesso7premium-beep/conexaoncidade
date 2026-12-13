import type { Metadata } from "next";
import Link from "next/link";
import { listTenants } from "@/lib/network/central";

export const metadata: Metadata = { title: "Tenants — Central Conexão Network" };
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  provisao: "Provisão",
  homologacao: "Homologação",
  ativo: "Ativo",
  suspenso: "Suspenso",
  encerrado: "Encerrado",
};

export default async function TenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const rows = await listTenants(q);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-ink">Tenants</h1>
          <p className="mt-1 text-sm text-ink-soft">Franquias municipais, portais regionais e operações da rede.</p>
        </div>
        <Link
          href="/redacao/network/tenants/novo"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-primary-dark"
        >
          + Novo tenant (homologação)
        </Link>
      </header>

      <form className="flex gap-2" action="/redacao/network/tenants" method="get">
        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Buscar por nome, slug ou domínio…"
          aria-label="Buscar tenant"
          className="w-full max-w-md rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        />
        <button type="submit" className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-bold text-ink">
          Buscar
        </button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-2">Nome</th>
              <th className="px-4 py-2">Slug</th>
              <th className="px-4 py-2">Território</th>
              <th className="px-4 py-2">Domínio</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Licença até</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink-soft">
                  Nenhum tenant encontrado.
                </td>
              </tr>
            )}
            {rows.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="px-4 py-2 font-semibold text-ink">{t.name}</td>
                <td className="px-4 py-2 text-ink-soft">{t.slug}</td>
                <td className="px-4 py-2 text-ink-soft">
                  {t.territory ? `${t.territory.name}${t.territory.ibgeCode ? ` (${t.territory.ibgeCode})` : ""}` : "—"}
                </td>
                <td className="px-4 py-2 text-ink-soft">{t.domain ?? "—"}</td>
                <td className="px-4 py-2">
                  <span className="rounded bg-surface-strong px-2 py-0.5 text-xs font-bold text-ink">
                    {STATUS_LABEL[t.status] ?? t.status}
                  </span>
                </td>
                <td className="px-4 py-2 text-ink-soft">
                  {t.licenseEndsAt ? new Date(t.licenseEndsAt).toLocaleDateString("pt-BR") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

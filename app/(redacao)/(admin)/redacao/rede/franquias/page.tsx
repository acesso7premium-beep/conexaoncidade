import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { tenants } from "@/lib/db/schema/network";
import { franchiseContracts, franchisePlans } from "@/lib/db/schema/franchising";
import { franchiseIndicators } from "@/lib/network/franchising";
import { formatDatePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Franquias — Painel Master" };

export const dynamic = "force-dynamic";

/** FASE F — Painel Master da franqueadora (dados REAIS do ambiente). */
export default async function FranquiasPage() {
  const db = getDb();
  const [rows, contratos, planos] = db
    ? await Promise.all([
        db.select().from(tenants),
        db.select().from(franchiseContracts),
        db.select().from(franchisePlans),
      ])
    : [[], [], []];
  const franquias = await Promise.all(
    rows.map(async (t) => ({ ...t, indicadores: await franchiseIndicators(t.id) }))
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Franquias — Painel Master</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Central da franqueadora: unidades territoriais, contratos, planos (valores
          parametrizáveis — nenhum valor comercial definitivo) e indicadores reais.
        </p>
      </header>

      {franquias.length === 0 ? (
        <p className="rounded-xl border border-line bg-background p-4 text-sm text-ink-soft">
          Nenhuma unidade cadastrada no ambiente (estado vazio honesto).
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-background shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3">Unidade</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Licença até</th>
                <th className="px-4 py-3">Equipe</th>
                <th className="px-4 py-3">Releases no território</th>
                <th className="px-4 py-3">Domínio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {franquias.map((t) => (
                <tr key={t.id} className="text-ink">
                  <td className="px-4 py-3 font-semibold">{t.name}</td>
                  <td className="px-4 py-3 text-ink-soft">{t.status}</td>
                  <td className="px-4 py-3 text-ink-soft">
                    {t.licenseEndsAt ? formatDatePtBR(t.licenseEndsAt) : "—"}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{t.indicadores.equipe}</td>
                  <td className="px-4 py-3 text-ink-soft">{t.indicadores.releasesTerritorio}</td>
                  <td className="px-4 py-3 text-ink-soft">{t.domain ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="text-sm font-bold text-ink">Contratos ({contratos.length})</h2>
          <ul className="mt-2 space-y-1 text-xs text-ink-soft">
            {contratos.length === 0 && <li>Nenhum contrato no ambiente.</li>}
            {contratos.map((c) => (
              <li key={c.id}>
                tenant {c.tenantId.slice(0, 8)}… · status <span className="font-semibold">{c.status}</span>
                {c.cofVersion ? ` · COF ${c.cofVersion}` : ""}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="text-sm font-bold text-ink">Planos (parâmetros — nunca definitivos)</h2>
          <ul className="mt-2 space-y-1 text-xs text-ink-soft">
            {planos.length === 0 && <li>Nenhum plano no ambiente.</li>}
            {planos.map((p) => (
              <li key={p.id}>
                {p.name} · mensalidade {p.mensalidadeCents}¢ · royalty {String(p.royaltyPercent)}% ·{" "}
                {(p.modules ?? []).join(", ") || "sem módulos"}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

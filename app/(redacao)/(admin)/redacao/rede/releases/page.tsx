import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { pressReleases } from "@/lib/db/schema/journalistic";
import { ReleaseForm } from "@/components/network/release-form";
import { formatDatePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Releases — Rede Jornalística" };

export const dynamic = "force-dynamic";

/** C4 — Painel de releases (Press Hub): criação e acompanhamento. */
export default async function ReleasesPage() {
  const db = getDb();
  const releases = db ? await db.select().from(pressReleases).orderBy(desc(pressReleases.createdAt)).limit(50) : [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Releases</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Criação, aprovação, embargo e distribuição de releases institucionais.
        </p>
      </header>

      <ReleaseForm />

      {releases.length === 0 ? (
        <p className="rounded-xl border border-line bg-background p-4 text-sm text-ink-soft">
          Nenhum release no ambiente (estado vazio honesto).
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-background shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Versão</th>
                <th className="px-4 py-3">Embargo</th>
                <th className="px-4 py-3">Distribuído em</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {releases.map((r) => (
                <tr key={r.id} className="text-ink">
                  <td className="px-4 py-3 font-semibold">{r.title}</td>
                  <td className="px-4 py-3 text-ink-soft">{r.status}</td>
                  <td className="px-4 py-3 text-ink-soft">v{r.currentVersion}</td>
                  <td className="px-4 py-3 text-ink-soft">
                    {r.embargoUntil ? formatDatePtBR(r.embargoUntil) : "—"}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">
                    {r.distributedAt ? formatDatePtBR(r.distributedAt) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

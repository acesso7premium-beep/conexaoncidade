import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishers } from "@/lib/db/schema/network";

export const metadata: Metadata = { title: "Veículos — Rede Jornalística" };

export const dynamic = "force-dynamic";

/** C1 — gerenciador de veículos (iPortal.news local). */
export default async function VeiculosPage() {
  const db = getDb();
  const veiculos = db ? await db.select().from(publishers).orderBy(desc(publishers.createdAt)) : [];

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-ink">Veículos</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Portais, jornais, rádios, TVs, blogs e miniportais da rede (iPortal.news).
          </p>
        </div>
        <Link
          href="/rede-de-noticias"
          className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:opacity-90"
        >
          Ver diretório público
        </Link>
      </header>

      {veiculos.length === 0 ? (
        <p className="rounded-xl border border-line bg-background p-4 text-sm text-ink-soft">
          Nenhum veículo cadastrado no ambiente (estado vazio honesto).
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-background shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Domínio externo</th>
                <th className="px-4 py-3">Editorias</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {veiculos.map((v) => (
                <tr key={v.id} className="text-ink">
                  <td className="px-4 py-3 font-semibold">{v.name}</td>
                  <td className="px-4 py-3 text-ink-soft">{v.kind}</td>
                  <td className="px-4 py-3 text-ink-soft">{v.externalDomain ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-soft">{(v.editorias ?? []).join(", ") || "—"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-ink-soft">
                      {v.status}
                    </span>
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

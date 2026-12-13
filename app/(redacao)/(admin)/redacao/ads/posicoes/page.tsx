import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Posições — Conexão Ads" };
export const dynamic = "force-dynamic";

/** POSIÇÕES (seções 19/41/80) — mapa publicitário estável. */
export default async function PosicoesPage() {
  const db = getDb();
  const slots = db ? await db.query.adSlots.findMany({ orderBy: [adSlots.code] }) : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Posições publicitárias</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Mapa estável de veiculação — espaços vazios recolhem automaticamente (sem CLS).
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Código</th>
              <th className="px-4 py-3 font-bold">Nome</th>
              <th className="px-4 py-3 font-bold">Página</th>
              <th className="px-4 py-3 font-bold">Desktop</th>
              <th className="px-4 py-3 font-bold">Mobile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slots.map((slot) => (
              <tr key={slot.id} className="hover:bg-surface/60">
                <td className="px-4 py-3 font-mono text-xs font-bold text-primary-dark">{slot.code}</td>
                <td className="px-4 py-3 font-semibold text-ink">{slot.name}</td>
                <td className="px-4 py-3 text-ink-soft">{slot.pageType}</td>
                <td className="px-4 py-3 text-xs text-ink-soft">{(slot.desktopSizes ?? []).join(" · ") || "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-soft">{(slot.mobileSizes ?? []).join(" · ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

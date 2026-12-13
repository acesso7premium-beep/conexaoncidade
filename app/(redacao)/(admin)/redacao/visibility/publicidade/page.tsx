import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import { adCampaignSlots } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Catálogo publicitário numerado" };
export const dynamic = "force-dynamic";

/**
 * PRT 018 C01/C02/C04 (versão administrativa) — CATÁLOGO DOS ESPAÇOS
 * NUMERADOS: fonte única do inventário (ad_slots), com número permanente,
 * código, superfície, dimensões por viewport, estado, campanhas vinculadas
 * e cobertura da Anistia. Dados reais do banco — nenhuma métrica simulada.
 */
export default async function PublicidadeCatalogPage() {
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const slots = await db.query.adSlots.findMany({ orderBy: [asc(adSlots.number)] });
  const links = await db.query.adCampaignSlots.findMany();
  const campaigns = await db.query.adCampaigns.findMany({
    columns: { id: true, name: true, status: true },
  });
  const linksBySlot = new Map<string, string[]>();
  for (const l of links) {
    const list = linksBySlot.get(l.slotId) ?? [];
    list.push(l.campaignId);
    linksBySlot.set(l.slotId, list);
  }
  const nameOf = new Map(campaigns.map((c) => [c.id, c]));

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Catálogo publicitário numerado</h1>
        <span className="text-xs font-semibold text-ink-soft">
          {slots.filter((s) => s.active).length} ativos de {slots.length} espaços
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        Número permanente por espaço (PRT 017/018) · fonte única: inventário real. Anistia = campanhas
        &ldquo;Macro de Cotia — Nov/2026&rdquo; vinculadas ao espaço.
      </p>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-3 py-3 font-bold">Nº</th>
              <th className="px-3 py-3 font-bold">Código</th>
              <th className="px-3 py-3 font-bold">Nome</th>
              <th className="px-3 py-3 font-bold">Superfície</th>
              <th className="px-3 py-3 font-bold">Dimensões (D/T/M)</th>
              <th className="px-3 py-3 font-bold">Estado</th>
              <th className="px-3 py-3 font-bold">Campanhas</th>
              <th className="px-3 py-3 font-bold">Anistia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slots.map((s) => {
              const ids = linksBySlot.get(s.id) ?? [];
              const hasAnistia = ids.some(
                (id) => nameOf.get(id)?.name.includes("Nov/2026")
              );
              return (
                <tr key={s.id} className="hover:bg-surface/60">
                  <td className="px-3 py-2.5 font-mono text-sm font-bold text-ink">
                    {String(s.number).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-ink-soft">{s.code}</td>
                  <td className="px-3 py-2.5 text-xs text-ink">{s.name}</td>
                  <td className="px-3 py-2.5 text-xs text-ink-soft">{s.pageType}</td>
                  <td className="px-3 py-2.5 text-[10px] font-mono text-ink-faint">
                    {[
                      (s.desktopSizes ?? []).join(","),
                      (s.tabletSizes ?? []).join(","),
                      (s.mobileSizes ?? []).join(","),
                    ]
                      .filter(Boolean)
                      .join(" / ") || "—"}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {s.active ? (
                      <span className="font-bold text-success">ativo</span>
                    ) : (
                      <span className="font-bold text-ink-faint">inativo</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-ink-soft">
                    {ids.length > 0
                      ? ids
                          .map((id) => {
                            const c = nameOf.get(id);
                            return c?.name.includes("Nov/2026")
                              ? "Anistia"
                              : c?.name.slice(0, 28) ?? "—";
                          })
                          .join(" · ")
                      : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {hasAnistia ? (
                      <span className="font-bold text-warning">✓ vinculada</span>
                    ) : s.active ? (
                      <span className="text-ink-faint">sem vínculo</span>
                    ) : (
                      <span className="text-ink-faint">n/a (inativo)</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-ink-faint">
        AD-HOME-04 (nº 14, native) e os inativos (16, 21, 22) sem vínculo da Anistia — motivos registrados no inventário PRT 017.
        Mapa público interativo e calendário de disponibilidade = FASE C/P2 (política comercial P18-DP02/03).
      </p>
    </div>
  );
}

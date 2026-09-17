import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adEvents } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Relatórios — Conexão Ads" };
export const dynamic = "force-dynamic";

/** RELATÓRIOS (seções 52-55) — agregados por campanha (sem dados pessoais). */
export default async function RelatoriosPage() {
  const db = getDb();
  const campaigns = db ? await db.query.adCampaigns.findMany({ orderBy: [desc(adCampaigns.createdAt)] }) : [];
  const events = db ? await db.query.adEvents.findMany({ orderBy: [desc(adEvents.createdAt)], limit: 5000 }) : [];

  const report = campaigns.map((campaign) => {
    const campaignEvents = events.filter((e) => e.campaignId === campaign.id);
    const impressions = campaignEvents.filter((e) => e.eventType === "impression").length;
    const clicks = campaignEvents.filter((e) => e.eventType === "click").length;
    const qr = campaignEvents.filter((e) => e.eventType === "qr_scan").length;
    const cities = [...new Set(campaignEvents.map((e) => e.city).filter(Boolean))].slice(0, 3);
    return {
      id: campaign.id,
      name: campaign.name,
      impressions,
      clicks,
      qr,
      ctr: impressions > 0 ? `${((clicks / impressions) * 100).toFixed(2)}%` : "—",
      cities,
    };
  });

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Relatórios comerciais</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Impressões, cliques, CTR, QR Codes e cidades por campanha — métricas
        honestas, sem bots e sem refresh repetitivo (seção 47).
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Campanha</th>
              <th className="px-4 py-3 font-bold">Impressões</th>
              <th className="px-4 py-3 font-bold">Cliques</th>
              <th className="px-4 py-3 font-bold">CTR</th>
              <th className="px-4 py-3 font-bold">QR</th>
              <th className="px-4 py-3 font-bold">Top cidades</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {report.map((row) => (
              <tr key={row.id} className="hover:bg-surface/60">
                <td className="px-4 py-3 font-semibold text-ink">{row.name}</td>
                <td className="px-4 py-3 tabular-nums text-ink">{row.impressions}</td>
                <td className="px-4 py-3 tabular-nums text-ink">{row.clicks}</td>
                <td className="px-4 py-3 tabular-nums text-primary-dark">{row.ctr}</td>
                <td className="px-4 py-3 tabular-nums text-ink">{row.qr}</td>
                <td className="px-4 py-3 text-xs text-ink-soft">{row.cities.join(", ") || "—"}</td>
              </tr>
            ))}
            {report.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-ink-faint">Nenhuma campanha ainda.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

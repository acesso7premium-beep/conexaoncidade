import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { Megaphone } from "lucide-react";
import { getDb } from "@/lib/db";
import { adCampaigns, adEvents, advertisers, adSlots } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Conexão Ads — Redação Conexão" };

export const dynamic = "force-dynamic";

/** CONEXÃO ADS — dashboard comercial (seções 33/52-55). */
export default async function AdsDashboardPage() {
  const db = getDb();

  const [campaigns, advertisersRows, slots, events] = db
    ? await Promise.all([
        db.query.adCampaigns.findMany({ orderBy: [desc(adCampaigns.createdAt)] }),
        db.query.advertisers.findMany(),
        db.query.adSlots.findMany(),
        db.query.adEvents.findMany({ orderBy: [desc(adEvents.createdAt)], limit: 500 }),
      ])
    : [[], [], [], []];

  const impressions = events.filter((e) => e.eventType === "impression").length;
  const clicks = events.filter((e) => e.eventType === "click").length;
  const qrScans = events.filter((e) => e.eventType === "qr_scan").length;
  const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : "—";

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="flex items-center gap-2 font-editorial text-2xl font-bold text-ink">
        <Megaphone className="size-6 text-primary" aria-hidden />
        Conexão Ads
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        Plataforma de publicidade regional — venda direta, campanhas locais,
        segmentação por cidade/editoria/dispositivo e métricas honestas.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <MetricCard label="Campanhas" value={campaigns.length} href="/redacao/ads/campanhas" />
        <MetricCard label="Anunciantes" value={advertisersRows.length} href="/redacao/ads/anunciantes" />
        <MetricCard label="Posições" value={slots.length} href="/redacao/ads/posicoes" />
        <MetricCard label="Impressões" value={impressions} href="/redacao/ads/relatorios" />
        <MetricCard label="CTR" value={ctr} href="/redacao/ads/relatorios" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="campanhas-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <div className="flex items-center justify-between">
            <h2 id="campanhas-titulo" className="text-sm font-bold text-ink">Campanhas recentes</h2>
            <Link href="/redacao/ads/campanhas" className="text-xs font-bold text-primary-dark hover:underline">
              Todas →
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {campaigns.slice(0, 6).map((campaign) => (
              <li key={campaign.id} className="flex items-center justify-between py-2 text-sm">
                <span className="font-semibold text-ink">{campaign.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  campaign.status === "ativa" ? "bg-success/15 text-success" : "bg-surface-strong text-ink-soft"
                }`}>
                  {campaign.status}
                </span>
              </li>
            ))}
            {campaigns.length === 0 && (
              <li className="py-6 text-center text-sm text-ink-faint">
                Nenhuma campanha cadastrada ainda — comece criando um anunciante.
              </li>
            )}
          </ul>
        </section>

        <section aria-labelledby="metricas-titulo" className="rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="metricas-titulo" className="text-sm font-bold text-ink">Métricas gerais</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-bold uppercase text-ink-faint">Cliques</dt>
              <dd className="text-2xl font-bold tabular-nums text-ink">{clicks}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-ink-faint">QR Scans</dt>
              <dd className="text-2xl font-bold tabular-nums text-ink">{qrScans}</dd>
            </div>
            <div className="col-span-2">
              <p className="text-xs leading-relaxed text-ink-faint">
                Impressões não contam bots, crawlers, preview administrativo
                nem refresh repetitivo (seção 47). Relatórios detalhados em{" "}
                <Link href="/redacao/ads/relatorios" className="font-bold text-primary-dark hover:underline">
                  Relatórios
                </Link>.
              </p>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

function MetricCard({ label, value, href }: { label: string; value: number | string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-line bg-background p-4 shadow-card transition-shadow hover:shadow-card-hover">
      <p className="font-editorial text-3xl font-bold tabular-nums text-ink">{value}</p>
      <p className="mt-1 text-xs font-semibold text-ink-soft">{label}</p>
    </Link>
  );
}

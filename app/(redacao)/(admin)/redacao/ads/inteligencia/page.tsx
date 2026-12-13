import { Metadata } from "next";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { getAdMetrics } from "@/lib/ads/metrics";
import { adSlots, adCampaigns, adCampaignSlots } from "@/lib/db/schema/business";
import { AdaptationQueue } from "@/lib/ads/adaptation-queue";
import { getProvider } from "@/lib/providers/registry";
import { and, count, eq, gt, isNull, or } from "drizzle-orm";

export const metadata: Metadata = { title: "Inteligência Publicitária — Anúncios" };

const DIAS = 30;

/** Central de Inteligência Publicitária (AD207) — dados REAIS, denominadores explícitos. */
export default async function InteligenciaPage() {
  const { session } = await guardAdminApi();
  if (!session || !canManageTaxonomy(session.role)) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-xl font-bold text-ink">Acesso restrito</h1>
        <p className="mt-2 text-sm text-ink-soft">Entre com um perfil administrativo para ver a inteligência publicitária.</p>
      </div>
    );
  }
  const db = getDb();
  if (!db) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-xl font-bold text-ink">Banco indisponível</h1>
      </div>
    );
  }

  const since = new Date(Date.now() - DIAS * 24 * 3600 * 1000);
  const storage = getProvider("storage");
  const [metrics, slots, vinculos, expirando, fila] = await Promise.all([
    getAdMetrics({ since }, { comercial: true }),
    db.select().from(adSlots).orderBy(adSlots.code),
    db
      .select({ slotId: adCampaignSlots.slotId, n: count(adCampaignSlots.campaignId).mapWith(Number) })
      .from(adCampaignSlots)
      .groupBy(adCampaignSlots.slotId),
    db
      .select({ name: adCampaigns.name, endsAt: adCampaigns.endsAt })
      .from(adCampaigns)
      .where(
        and(
          eq(adCampaigns.isActive, true),
          or(isNull(adCampaigns.endsAt), gt(adCampaigns.endsAt, new Date())),
          eq(adCampaigns.status, "ativa")
        )
      )
      .orderBy(adCampaigns.endsAt),
    storage ? new AdaptationQueue(storage).stats() : Promise.resolve({ pendentes: 0, processando: 0, concluidos: 0, cancelados: 0, falhas: 0, interrompidos: 0, maisAntigaPendente: null }),
  ]);

  const porSlot = new Map(vinculos.map((v) => [v.slotId, v.n]));
  const ativos = slots.filter((s) => s.active).length;
  const comVinculo = slots.filter((s) => (porSlot.get(s.id) ?? 0) > 0).length;
  const vazios = ativos - comVinculo;
  const agora = Date.now();
  const proximas = expirando.filter((c) => c.endsAt && c.endsAt.getTime() - agora < 30 * 24 * 3600 * 1000);

  const total = metrics.impressions + metrics.clicks;
  const pct = (n: number, d: number) => (d === 0 ? "N/A" : `${Math.round((n / d) * 100)}%`);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Central de Inteligência Publicitária</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Últimos {DIAS} dias · relatório comercial (sintéticos/administrativos excluídos — AD206) ·{" "}
        <a className="underline" href={`/api/v1/admin/ads/metricas/export?dias=${DIAS}`}>
          Exportar CSV
        </a>
      </p>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Indicadores">
        {[
          ["Impressões elegíveis", String(metrics.impressions)],
          ["Cliques válidos", String(metrics.clicks)],
          ["CTR", String(metrics.ctr)],
          ["Excluídos (sintéticos)", String(metrics.excludedEvents)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-4">
            <p className="text-xs text-ink-soft">{label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-bold text-ink">Ocupação publicitária (AD212)</h2>
          <p className="mt-2 text-xs text-ink-soft">
            {slots.length} cadastrados · {ativos} ativos · {comVinculo} com vínculo · {vazios} ativos sem
            vínculo · não classificados nos relatórios: {metrics.unclassifiedEvents}
          </p>
          <table className="mt-3 w-full text-xs">
            <thead>
              <tr className="text-left text-ink-soft">
                <th className="py-1">Slot</th>
                <th>Página</th>
                <th>Ativo</th>
                <th>Vínculos</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-1 font-mono">{s.code}</td>
                  <td>{s.pageType}</td>
                  <td>{s.active ? "sim" : "não"}</td>
                  <td>{porSlot.get(s.id) ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <h2 className="text-sm font-bold text-ink">Desempenho por dispositivo</h2>
            <table className="mt-2 w-full text-xs">
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="py-1">Dispositivo</th>
                  <th>Impressões</th>
                  <th>Cliques</th>
                  <th>CTR</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(metrics.byDevice).sort().map(([d, c]) => (
                  <tr key={d} className="border-t border-line">
                    <td className="py-1">{d || "(vazio)"}</td>
                    <td>{c.impressions}</td>
                    <td>{c.clicks}</td>
                    <td>{c.ctr}</td>
                  </tr>
                ))}
                {Object.keys(metrics.byDevice).length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-2 text-ink-soft">
                      Sem eventos no período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <h2 className="text-sm font-bold text-ink">Saúde da fila de adaptação (AD220)</h2>
            <p className="mt-2 text-xs text-ink-soft">
              pendentes {fila.pendentes} · processando {fila.processando} · concluídos {fila.concluidos} ·
              falhas {fila.falhas} · cancelados {fila.cancelados} · interrompidos {fila.interrompidos}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <h2 className="text-sm font-bold text-ink">Campanhas próximas do vencimento (AD214)</h2>
            <ul className="mt-2 text-xs">
              {proximas.slice(0, 8).map((c) => (
                <li key={c.name} className="border-t border-line py-1">
                  {c.name} — até {c.endsAt?.toISOString().slice(0, 10) ?? "sem prazo"}
                </li>
              ))}
              {proximas.length === 0 && <li className="py-1 text-ink-soft">Nenhuma nos próximos 30 dias.</li>}
            </ul>
          </div>
        </div>
      </section>

      <p className="mt-6 text-xs text-ink-soft">
        Ocupação por slot: {pct(comVinculo, ativos)} (com vínculo ÷ ativos). Dados não coletados ≠ zero: períodos
        sem eventos aparecem vazios, nunca como 0% inventado.
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import { and, gte, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adMetricEvents, redirectEvents } from "@/lib/db/schema/comercial";
import {
  aggregateDaily,
  classifyMetricEvent,
  computeCtr,
  qualityReport,
  METRIC_PHASES,
  type MetricPhase,
} from "@/lib/comercial/janela2/metricas";

export const metadata: Metadata = { title: "Métricas Publicitárias — Visibility Engine" };
export const dynamic = "force-dynamic";

const PHASE_LABEL: Record<MetricPhase, string> = {
  CORTESIA: "Cortesia",
  CONTRATUAL: "Contratual",
  HISTORICA: "Histórica",
  TESTE_PREVIEW: "Teste/Preview",
  NAO_ATRIBUIDA: "Não atribuída",
};

const KIND_LABEL: Record<string, string> = {
  render_servido: "Render servido",
  impressao_visivel: "Impressão visível",
  clique: "Cliques",
};

/**
 * PRT 020 ADENDO 012 — FASE C: PAINEL DE MÉTRICAS (números reais ou
 * estado vazio — nunca fictício). Cortesia/contratual/histórica
 * segregados por timestamp real; excluídos nunca somam; lacunas de
 * instrumentação evidenciadas; CTR N/D sem denominador compatível.
 */
export default async function MetricasPage() {
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const now = new Date();
  const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [events, redirects] = await Promise.all([
    db.query.adMetricEvents.findMany({
      where: and(gte(adMetricEvents.occurredAt, from), lte(adMetricEvents.occurredAt, now)),
      limit: 20000,
    }),
    db.query.redirectEvents.findMany({
      where: and(gte(redirectEvents.occurredAt, from), lte(redirectEvents.occurredAt, now)),
      limit: 20000,
    }),
  ]);

  // Cliques do redirect com fase classificada por timestamp real.
  const janWindow = { startsAt: new Date("2026-12-31T03:00:00Z"), endsAt: new Date("2027-01-31T03:00:00Z"), displayStartsAt: new Date("2026-12-29T15:15:31Z") };
  const redirectRows = redirects.map((r) => {
    const c = classifyMetricEvent(
      {
        kind: "clique",
        campaignId: "jan2027",
        pieceRef: r.peca,
        slotNumber: r.slot,
        surface: "redirect",
        device: null,
        citySlug: null,
        source: "redirect",
        dedupKey: r.id,
        occurredAt: r.occurredAt,
        isTest: r.class === "teste",
        invalidInteraction: false,
      },
      janWindow
    );
    return { occurredAt: r.occurredAt, kind: "clique" as const, phase: c.phase, excluded: c.excluded };
  });

  const all = [
    ...events.map((e) => ({ occurredAt: e.occurredAt, kind: e.kind as "clique" | "render_servido" | "impressao_visivel", phase: e.phase as MetricPhase, excluded: e.excluded })),
    ...redirectRows,
  ];

  const totals = new Map<string, number>();
  for (const e of all) {
    if (e.excluded) continue;
    const k = `${e.phase}|${e.kind}`;
    totals.set(k, (totals.get(k) ?? 0) + 1);
  }
  const clicks = totals.get("CONTRATUAL|clique") ?? 0;
  const imps = totals.get("CONTRATUAL|impressao_visivel") ?? 0;
  const renders = totals.get("CONTRATUAL|render_servido") ?? 0;
  const ctr = computeCtr(clicks, imps);
  const daily = aggregateDaily(all);
  const quality = qualityReport(
    events.map((e) => ({ occurredAt: e.occurredAt, excluded: e.excluded, exclusionReason: e.exclusionReason })),
    from,
    now
  );

  const card = (label: string, value: string | number, hint: string) => (
    <div className="rounded-lg border border-line bg-background p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
      <p className="mt-0.5 text-[11px] text-ink-soft">{hint}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Métricas Publicitárias</h1>
        <a
          href={`/api/v1/admin/ads/metricas?formato=csv&de=${from.toISOString()}&ate=${now.toISOString()}`}
          className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-primary hover:bg-surface"
        >
          Baixar CSV (com definições)
        </a>
      </div>
      <p className="text-xs text-ink-soft">
        Fonte única: eventos do portal (beacon + redirect). GA4 é complementar e NUNCA é somada aqui.
        Render servido ≠ visibilidade; clique ≠ visita confirmada; CTR N/D sem denominador compatível;
        dias sem eventos = LACUNAS de instrumentação (nunca zero). Fases por timestamp real do servidor.
      </p>

      <section className="grid gap-3 sm:grid-cols-4">
        {card("Cliques (contratual)", clicks, "interação válida no redirect/fonte canônica")}
        {card("Impressões visíveis (contratual)", imps, "regra ≥50% por ≥1s quando instrumentada")}
        {card("Render servido (contratual)", renders, "criativo no HTML — NÃO prova visibilidade")}
        {card("CTR (contratual)", ctr === "N/D" ? "N/D" : `${ctr}%`, "cliques ÷ impressões do mesmo escopo")}
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Por fase (últimos 30 dias)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 pr-3">Fase</th>
                <th className="py-1.5 pr-3">Render servido</th>
                <th className="py-1.5 pr-3">Impressão visível</th>
                <th className="py-1.5 pr-3">Cliques</th>
              </tr>
            </thead>
            <tbody>
              {METRIC_PHASES.map((phase) => (
                <tr key={phase} className="border-b border-line/60">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{PHASE_LABEL[phase]}</td>
                  <td className="py-1.5 pr-3 text-ink">{totals.get(`${phase}|render_servido`) ?? 0}</td>
                  <td className="py-1.5 pr-3 text-ink">{totals.get(`${phase}|impressao_visivel`) ?? 0}</td>
                  <td className="py-1.5 pr-3 text-ink">{totals.get(`${phase}|clique`) ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-ink-soft">
          Cortesia e histórica NUNCA contam como entrega contratual. TESTE_PREVIEW e excluídos nunca somam.
        </p>
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Agregação diária</h2>
        {daily.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Sem eventos válidos no período (estado vazio — não é zero).</p>
        ) : (
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 pr-3">Dia (UTC)</th>
                <th className="py-1.5 pr-3">Fase</th>
                <th className="py-1.5 pr-3">Tipo</th>
                <th className="py-1.5">Qtd</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={`${d.day}|${d.phase}|${d.kind}`} className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-ink">{d.day}</td>
                  <td className="py-1.5 pr-3 text-ink">{PHASE_LABEL[d.phase]}</td>
                  <td className="py-1.5 pr-3 text-ink">{KIND_LABEL[d.kind]}</td>
                  <td className="py-1.5 text-ink">{d.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Qualidade</h2>
        <p className="mt-1 text-sm text-ink">
          Recebidos: {quality.totalRecebidos} · válidos: {quality.validos} · excluídos: {quality.excluidos}
          {quality.semInstrumentacao && " · SEM instrumentação no período (lacuna integral)"}
        </p>
        {Object.keys(quality.porMotivo).length > 0 && (
          <ul className="mt-1 text-xs text-ink-soft">
            {Object.entries(quality.porMotivo).map(([motivo, n]) => (
              <li key={motivo}>{motivo}: {n}</li>
            ))}
          </ul>
        )}
        {quality.lacunasDias.length > 0 && (
          <p className="mt-2 text-xs font-semibold text-amber-700">
            ⚠ {quality.lacunasDias.length} dia(s) sem eventos (lacuna de instrumentação — não é zero):{" "}
            {quality.lacunasDias.slice(0, 10).join(", ")}{quality.lacunasDias.length > 10 ? "…" : ""}
          </p>
        )}
      </section>
    </div>
  );
}

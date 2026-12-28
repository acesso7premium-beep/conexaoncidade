import type { Metadata } from "next";
import { and, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adCreatives, adCampaignSlots, adSlots } from "@/lib/db/schema/business";
import { adCampaignHistoryModes, adDisplayControls } from "@/lib/db/schema/comercial";
import {
  campaignVisibleInPeriod,
  resolveDisplayDecision,
  resolveHistoryMode,
} from "@/lib/ads/history-controls";
import HistoricoBeacon from "@/components/publicidade/historico-beacon";

export const metadata: Metadata = {
  title: "Acervo Publicitário Histórico — Conexão na Cidade",
  description: "Campanhas publicitárias históricas do portal, mês a mês, preservando anunciantes, formatos e espaços originais.",
};
export const dynamic = "force-dynamic";

/**
 * PRT 020 ADENDO 001 — ACERVO HISTÓRICO PÚBLICO (mês/ano).
 * Peças ORIGINAIS do período (modo preferencial), Anistia preservada,
 * visualizações históricas separadas das impressões comerciais.
 */
export default async function HistoricoPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; mes?: string }>;
}) {
  const { ano: anoParam, mes: mesParam } = await searchParams;
  const now = new Date();
  const ano = parseInt(anoParam ?? "", 10) || now.getFullYear();
  const mes = parseInt(mesParam ?? "", 10) || now.getMonth() + 1;
  const valid = mes >= 1 && mes <= 12 && ano >= 2020 && ano <= 2100;
  const db = getDb();

  const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const anosDisponiveis: number[] = [];
  for (let y = now.getFullYear(); y >= 2020; y--) anosDisponiveis.push(y);

  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;
  if (!valid) return <p className="p-6 text-sm text-ink-soft">Período inválido.</p>;

  const periodStart = new Date(Date.UTC(ano, mes - 1, 1));
  const periodEnd = new Date(Date.UTC(ano, mes, 1));

  const candidates = await db.query.adCampaigns.findMany({
    where: and(
      gte(adCampaigns.startsAt, new Date(Date.UTC(2020, 0, 1))),
      lt(adCampaigns.startsAt, periodEnd),
      inArray(adCampaigns.status, ["ativa", "agendada", "pausada", "encerrada", "restaurada", "restaurada_historica"] as never[])
    ),
    limit: 400,
  });
  const campaigns = candidates.filter((c) =>
    campaignVisibleInPeriod({ id: c.id, status: String(c.status), startsAt: c.startsAt, endsAt: c.endsAt }, ano, mes)
  );

  const ids = campaigns.map((c) => c.id);
  const modes = ids.length
    ? await db.query.adCampaignHistoryModes.findMany({ where: (t, { inArray: ia }) => ia(t.campaignId, ids) })
    : [];
  const controls = await db.query.adDisplayControls.findMany({
    where: (t, { eq }) => eq(t.kind, "historico"),
  });
  const creatives = ids.length
    ? await db.query.adCreatives.findMany({ where: (t, { inArray: ia }) => ia(t.campaignId, ids) })
    : [];
  const links = ids.length
    ? await db.query.adCampaignSlots.findMany({ where: (t, { inArray: ia }) => ia(t.campaignId, ids) })
    : [];
  const slotRows = links.length
    ? await db.query.adSlots.findMany({ where: (t, { inArray: ia }) => ia(t.id, [...new Set(links.map((l) => l.slotId))]) })
    : [];
  const slotById = new Map(slotRows.map((s) => [s.id, s]));

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="font-editorial text-2xl font-bold text-ink">Acervo Publicitário Histórico</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Campanhas por mês e ano, preservando anunciantes, formatos, espaços numerados e peças originais do período.
        Visualizações históricas são registradas separadamente das impressões comerciais atuais.
      </p>

      <form method="get" action="/publicidade/historico" className="mt-4 flex flex-wrap items-center gap-2">
        <select name="ano" defaultValue={ano} aria-label="Ano" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
          {anosDisponiveis.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select name="mes" defaultValue={mes} aria-label="Mês" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
          {meses.map((m, i) => (
            <option key={i + 1} value={i + 1}>{m}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
          Ver período
        </button>
      </form>

      <section className="mt-6 space-y-4">
        {campaigns.length === 0 && (
          <p className="rounded-lg border border-line bg-surface px-4 py-6 text-center text-sm text-ink-faint">
            Nenhuma campanha registrada para {meses[mes - 1]} de {ano}.
          </p>
        )}
        {campaigns.map((c) => {
          const mode = resolveHistoryMode(modes.map((m) => ({ campaignId: m.campaignId, mode: m.mode })), c.id);
          const linked = links
            .filter((l) => l.campaignId === c.id)
            .map((l) => slotById.get(l.slotId))
            .filter(Boolean)
            .map((s) => ({ number: s!.number, code: s!.code }));
          const decision = resolveDisplayDecision(
            controls.map((k) => ({
              scope: k.scope as never, targetKey: k.targetKey, kind: "historico",
              enabled: k.enabled, validFrom: k.validFrom, validTo: k.validTo,
            })),
            "historico",
            { page: "/publicidade/historico", campaignId: c.id, slotNumber: linked[0]?.number ?? 0, device: "desktop", municipalitySlug: "", miniportalSlug: null },
            now
          );
          const arts = creatives.filter((cr) => cr.campaignId === c.id);
          const showOriginal = mode === "original" && decision.display;
          const showAtual = mode === "atual" && decision.display;
          const showNone = mode === "nenhuma" || !decision.display;

          return (
            <article key={c.id} className="rounded-xl border border-line bg-background p-4 shadow-card">
              <h2 className="font-bold text-ink">{c.name}</h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                Anunciante: {c.advertiser ?? "—"} · Vigência original: {c.startsAt?.toLocaleDateString("pt-BR") ?? "?"} → {c.endsAt?.toLocaleDateString("pt-BR") ?? "?"}
                {["restaurada", "restaurada_historica"].includes(String(c.status)) && (
                  <span className="ml-2 rounded bg-success/15 px-1.5 py-0.5 font-bold text-success">Anistia — restaurada</span>
                )}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                Espaços originais: {linked.length > 0 ? linked.map((l) => `${String(l.number).padStart(2, "0")} ${l.code}`).join(" · ") : "—"}
              </p>

              {showNone && (
                <p className="mt-2 rounded-md bg-surface px-3 py-2 text-xs text-ink-faint">
                  Exibição publicitária desativada para esta campanha (modo configurado ou controle global).
                </p>
              )}
              {showAtual && (
                <p className="mt-2 rounded-md bg-surface px-3 py-2 text-xs text-ink-soft">
                  Modo configurado: publicidade ATUAL. Veja as peças vigentes em{" "}
                  <a href="/publicidade" className="font-bold text-primary underline">/publicidade</a>.
                </p>
              )}
              {showOriginal && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {arts.map((a) => (
                    <figure key={a.id} className="rounded-lg border border-line bg-surface p-2">
                      {a.fileUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={a.fileUrl}
                          alt={a.alt ?? a.name}
                          width={a.width ?? undefined}
                          height={a.height ?? undefined}
                          className="h-auto max-w-full rounded"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-20 w-40 items-center justify-center rounded bg-surface-strong text-[10px] text-ink-faint">
                          {a.width}×{a.height} · arquivo não publicado
                        </div>
                      )}
                      <figcaption className="mt-1 text-[10px] text-ink-faint">
                        {a.name} · {a.viewport} · {a.width}×{a.height}
                      </figcaption>
                    </figure>
                  ))}
                  {arts.length === 0 && (
                    <p className="text-xs text-ink-faint">Sem peças registradas para esta campanha.</p>
                  )}
                </div>
              )}
              {showOriginal && (
                <HistoricoBeacon
                  campaignId={c.id}
                  slotNumber={linked[0]?.number ?? null}
                  ano={ano}
                  mes={mes}
                  active={arts.length > 0}
                />
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}

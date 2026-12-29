import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { panelEnabled } from "@/lib/comercial/panel";
import { loadPainelAnunciante } from "@/lib/comercial/janela2/painel-loader";
import { METRIC_PHASES, type MetricPhase } from "@/lib/comercial/janela2/metricas";

export const metadata: Metadata = { title: "Central do Anunciante — Conexão na Cidade" };
export const dynamic = "force-dynamic";

const PHASE_LABEL: Record<MetricPhase, string> = {
  CORTESIA: "Cortesia",
  CONTRATUAL: "Contratual",
  HISTORICA: "Histórica",
  TESTE_PREVIEW: "Teste/Preview",
  NAO_ATRIBUIDA: "Não atribuída",
};

const fmt = (d: Date | null) =>
  d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";

/**
 * PRT 020 ADENDO 012 — FASE D: CENTRAL DO ANUNCIANTE (painel real).
 * Flag desativada por padrão (política P18-DP05). Quando ativa: dados
 * REAIS por vínculo Conexão ID (loader compartilhado com a API) —
 * estados explícitos (sem vínculo/pendente/revogado/ativo), campanhas
 * PRÓPRIAS com fase e cortesia separada, métricas das próprias
 * campanhas (nunca de terceiros), renovação. Nenhum placeholder.
 */
export default async function AnunciantePage() {
  const enabled = panelEnabled(process.env.COMMERCIAL_PANEL_ENABLED);
  if (!enabled) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p role="status" className="mt-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          Módulo em implantação. A ativação depende da aprovação da política comercial
          P18-DP05 (painel e onboarding via Conexão ID). Enquanto isso, o catálogo e o
          orçamento públicos seguem disponíveis em{" "}
          <a href="/publicidade" className="font-bold text-primary underline">/publicidade</a>.
        </p>
      </main>
    );
  }

  const session = await getSession();
  if (!session) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Acesso restrito a organizações anunciantes.{" "}
          <a href="/login" className="font-bold text-primary underline">Entrar com Conexão ID</a>.
        </p>
      </main>
    );
  }

  const db = getDb();
  if (!db) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p role="status" className="mt-3 text-sm text-ink-soft">Banco indisponível — tente novamente.</p>
      </main>
    );
  }

  const painel = await loadPainelAnunciante(db, session.userId);

  if (painel.estado !== "ativo") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p role="status" className="mt-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          {painel.aviso}
        </p>
        <p className="mt-2 text-xs text-ink-soft">
          Estado do vínculo: <span className="font-bold">{painel.estado.replace("_", " ")}</span>. O onboarding
          é feito pelo administrador do veículo com aprovação humana (convite opaco, expirável e de uso único).
        </p>
      </main>
    );
  }

  const m = painel.metricas!;
  const card = (label: string, value: string | number, hint: string) => (
    <div className="rounded-lg border border-line bg-background p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
      <p className="mt-0.5 text-[11px] text-ink-soft">{hint}</p>
    </div>
  );

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {painel.vinculos.map((v) => v.anuncianteNome ?? v.anuncianteId).join(", ")} · papel:{" "}
          <span className="font-bold">{painel.vinculos[0]?.papel}</span>
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-4">
        {card("Cliques (contratual)", m.porFase.CONTRATUAL.clique, "interações válidas — não é visita confirmada")}
        {card("Impressões visíveis (contratual)", m.porFase.CONTRATUAL.impressao_visivel, "≥50% por ≥1s quando instrumentada")}
        {card("Render servido (contratual)", m.porFase.CONTRATUAL.render_servido, "criativo no HTML — não prova visibilidade")}
        {card("CTR (contratual)", m.ctrContratual === "N/D" ? "N/D" : `${m.ctrContratual}%`, "denominador compatível ou N/D")}
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Campanhas (somente as suas)</h2>
        {painel.campanhas.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Nenhuma campanha vinculada à sua organização.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-faint">
                  <th className="py-1.5 pr-3">Campanha</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 pr-3">Fase atual</th>
                  <th className="py-1.5 pr-3">Contrato</th>
                  <th className="py-1.5">Exibição</th>
                </tr>
              </thead>
              <tbody>
                {painel.campanhas.map((c) => (
                  <tr key={c.id} className="border-b border-line/60">
                    <td className="py-1.5 pr-3 font-semibold text-ink">{c.nome}</td>
                    <td className="py-1.5 pr-3 text-ink">{c.status}</td>
                    <td className="py-1.5 pr-3">
                      <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${c.cortesia ? "bg-amber-500/15 text-amber-700" : "bg-success/15 text-success"}`}>
                        {PHASE_LABEL[c.fase as MetricPhase] ?? c.fase}
                      </span>
                      {c.cortesia && <span className="ml-1 text-[11px] text-amber-700">sem cobrança</span>}
                    </td>
                    <td className="py-1.5 pr-3 text-ink">{fmt(c.inicioContrato)} → {fmt(c.fimContrato)}</td>
                    <td className="py-1.5 text-ink">{fmt(c.exibicaoInicio)} → {fmt(c.exibicaoFim)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-[11px] text-ink-soft">
          Cortesia aparece SEPARADA e nunca conta como entrega contratual. Métricas por fase no painel
          administrativo do veículo; exportação conforme papel (permissões no vínculo).
        </p>
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Métricas por fase (suas campanhas)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 pr-3">Fase</th>
                <th className="py-1.5 pr-3">Cliques</th>
                <th className="py-1.5 pr-3">Impressão visível</th>
                <th className="py-1.5">Render servido</th>
              </tr>
            </thead>
            <tbody>
              {METRIC_PHASES.map((phase) => (
                <tr key={phase} className="border-b border-line/60">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{PHASE_LABEL[phase]}</td>
                  <td className="py-1.5 pr-3 text-ink">{m.porFase[phase].clique}</td>
                  <td className="py-1.5 pr-3 text-ink">{m.porFase[phase].impressao_visivel}</td>
                  <td className="py-1.5 text-ink">{m.porFase[phase].render_servido}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-ink-soft">{m.nota} Total válido: {m.totalValidos}.</p>
      </section>

      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Renovação</h2>
        {painel.renovacoes.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Nenhuma solicitação de renovação das suas campanhas.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm text-ink">
            {painel.renovacoes.map((r, i) => (
              <li key={i}>
                Campanha {r.campanhaId.slice(0, 8)}… — <span className="font-bold">{r.status}</span> ({fmt(r.criadaEm)})
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-ink-soft">
          Orçamentos e políticas comerciais permanecem parametrizados/sob consulta — nenhum pagamento ou
          Finance sandbox é habilitado por este painel.
        </p>
      </section>
    </main>
  );
}

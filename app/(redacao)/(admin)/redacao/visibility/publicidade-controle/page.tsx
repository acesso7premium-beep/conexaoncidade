import type { Metadata } from "next";
import { asc, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import {
  adDisplayControls,
  adCampaignHistoryModes,
  adAgentPermissions,
  adImportLotes,
  adCampaignAutomation,
} from "@/lib/db/schema/comercial";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput } from "@/components/admin/field";
import { AGENT_OPERATIONS } from "@/lib/comercial/automation/agent-permissions";

export const metadata: Metadata = { title: "Controle Publicitário — Visibility Engine" };
export const dynamic = "force-dynamic";

/**
 * PRT 020 ADENDOS 001+002 — CENTRAL DE CONTROLE E AUTOMAÇÃO
 * PUBLICITÁRIA (Super Admin). Toggles por escopo (comercial×histórico
 * independentes), modos históricos (preferencial original), modos de
 * gerenciamento (MANUAL/ASSISTIDO/AUTOMÁTICO), permissões permanentes
 * do agente (padrão: aprovação humana) e importação em lote.
 */
export default async function ControlePage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { erro, ok } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const [controles, modos, permissoes, lotes, automacoes, campanhas] = await Promise.all([
    db.query.adDisplayControls.findMany({ orderBy: [asc(adDisplayControls.scope), asc(adDisplayControls.targetKey)], limit: 300 }),
    db.query.adCampaignHistoryModes.findMany({ limit: 200 }),
    db.query.adAgentPermissions.findMany({ limit: 50 }),
    db.query.adImportLotes.findMany({ orderBy: [desc(adImportLotes.createdAt)], limit: 20 }),
    db.query.adCampaignAutomation.findMany({ limit: 200 }),
    db.query.adCampaigns.findMany({
      orderBy: [desc(adCampaigns.createdAt)],
      limit: 100,
      columns: { id: true, name: true, status: true },
    }),
  ]);
  const modeByCampaign = new Map(modos.map((m) => [m.campaignId, m.mode]));
  const automByCampaign = new Map(automacoes.map((a) => [a.campaignId, a.mode]));
  const policyByOp = new Map(permissoes.map((p) => [p.operation, p.policy]));

  const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="font-editorial text-2xl font-bold text-ink">Central de Controle Publicitário</h1>
      {erro && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {ok && <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{ok}</p>}

      {/* CONTROLES GLOBAIS */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Ativação global (comercial × histórico independentes)</h2>
        <div className="mt-2 flex flex-wrap gap-3">
          {(["comercial", "historico"] as const).map((kind) => {
            const row = controles.find((c) => c.scope === "global" && c.kind === kind);
            const enabled = row?.enabled ?? true;
            return (
              <form key={kind} method="post" action="/api/v1/admin/ads/controles" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                <CsrfInput />
                <input type="hidden" name="scope" value="global" />
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                <p className="font-bold text-ink">
                  Publicidade {kind === "comercial" ? "comercial atual" : "histórica"}:{" "}
                  <span className={enabled ? "text-success" : "text-danger"}>{enabled ? "ATIVA" : "DESATIVADA"}</span>
                </p>
                <button type="submit" className="mt-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                  {enabled ? "Desativar" : "Ativar"}
                </button>
              </form>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">
          Sem controle registrado = comportamento atual preservado. Agendamento disponível no formulário abaixo.
        </p>
      </section>

      {/* CONTROLE POR ESCOPO (com agendamento) */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Controle por escopo (página, campanha, espaço, dispositivo, município, miniportal)</h2>
        <form method="post" action="/api/v1/admin/ads/controles" className="mt-2 grid gap-3 md:grid-cols-6">
          <CsrfInput />
          <Field label="Escopo" htmlFor="c-scope">
            <SelectInput id="c-scope" name="scope" defaultValue="pagina">
              <option value="pagina">Página</option>
              <option value="campanha">Campanha</option>
              <option value="espaco">Espaço numerado</option>
              <option value="dispositivo">Dispositivo</option>
              <option value="municipio">Município</option>
              <option value="miniportal">Miniportal</option>
            </SelectInput>
          </Field>
          <Field label="Alvo (slug/id/número)" htmlFor="c-target">
            <TextInput id="c-target" name="target_key" placeholder="ex.: /tema/x, 11, cotia, mobile" />
          </Field>
          <Field label="Tipo" htmlFor="c-kind">
            <SelectInput id="c-kind" name="kind" defaultValue="comercial">
              <option value="comercial">Comercial atual</option>
              <option value="historico">Histórica</option>
            </SelectInput>
          </Field>
          <Field label="Estado" htmlFor="c-enabled">
            <SelectInput id="c-enabled" name="enabled" defaultValue="true">
              <option value="true">Ativar</option>
              <option value="false">Desativar</option>
            </SelectInput>
          </Field>
          <Field label="Agendar de (vazio = já)" htmlFor="c-de">
            <TextInput id="c-de" name="valid_from" type="datetime-local" />
          </Field>
          <Field label="Agendar até (vazio = sem fim)" htmlFor="c-ate">
            <TextInput id="c-ate" name="valid_to" type="datetime-local" />
          </Field>
          <div className="col-span-full">
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
              Aplicar controle
            </button>
          </div>
        </form>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink-soft">
          {controles.slice(0, 25).map((c) => (
            <li key={c.id}>
              [{c.kind}] {c.scope}/{c.targetKey || "global"} → {c.enabled ? "ATIVO" : "DESATIVADO"}
              {c.validFrom || c.validTo ? ` (${fmt(c.validFrom)} → ${fmt(c.validTo)})` : ""}
            </li>
          ))}
          {controles.length === 0 && <li className="text-ink-faint">Nenhum controle registrado.</li>}
        </ul>
      </section>

      {/* MODOS HISTÓRICOS + AUTOMAÇÃO POR CAMPANHA */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Campanhas: modo histórico (original/atual/nenhuma) e gerenciamento (manual/assistido/automático)</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
                <th className="px-2 py-1.5 font-bold">Campanha</th>
                <th className="px-2 py-1.5 font-bold">Modo histórico</th>
                <th className="px-2 py-1.5 font-bold">Gerenciamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {campanhas.slice(0, 30).map((c) => (
                <tr key={c.id}>
                  <td className="px-2 py-1.5 text-xs font-bold text-ink">{c.name}</td>
                  <td className="px-2 py-1.5">
                    <form method="post" action="/api/v1/admin/ads/historico-modos" className="flex items-center gap-1">
                      <CsrfInput />
                      <input type="hidden" name="campaign_id" value={c.id} />
                      <SelectInput name="mode" defaultValue={modeByCampaign.get(c.id) ?? "original"}>
                        <option value="original">Original do período</option>
                        <option value="atual">Publicidade atual</option>
                        <option value="nenhuma">Não exibir</option>
                      </SelectInput>
                      <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">Salvar</button>
                    </form>
                  </td>
                  <td className="px-2 py-1.5">
                    <form method="post" action="/api/v1/admin/ads/automacao" className="flex items-center gap-1">
                      <CsrfInput />
                      <input type="hidden" name="action" value="modo" />
                      <input type="hidden" name="campaign_id" value={c.id} />
                      <SelectInput name="mode" defaultValue={automByCampaign.get(c.id) ?? "manual"}>
                        <option value="manual">MANUAL</option>
                        <option value="assistido">ASSISTIDO POR IA</option>
                        <option value="automatico">AUTOMÁTICO</option>
                      </SelectInput>
                      <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">Salvar</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* PERMISSÕES PERMANENTES DO AGENTE */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Permissões permanentes do agente (padrão: aprovação humana)</h2>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {AGENT_OPERATIONS.map((op) => (
            <form key={op} method="post" action="/api/v1/admin/ads/automacao" className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2">
              <CsrfInput />
              <input type="hidden" name="action" value="permissao" />
              <input type="hidden" name="operation" value={op} />
              <span className="font-mono text-xs font-bold text-ink">{op}</span>
              <SelectInput name="policy" defaultValue={policyByOp.get(op) ?? "aprovacao_humana"}>
                <option value="aprovacao_humana">Aprovação humana</option>
                <option value="automatico">Automático</option>
              </SelectInput>
              <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">Salvar</button>
            </form>
          ))}
        </div>
      </section>

      {/* IMPORTAÇÃO EM LOTE */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Importação em lote (modo automático)</h2>
        <form method="post" action="/api/v1/admin/ads/automacao/lotes" encType="multipart/form-data" className="mt-2 grid gap-3 md:grid-cols-4">
          <CsrfInput />
          <Field label="Campanha" htmlFor="l-camp">
            <SelectInput id="l-camp" name="campaign_id" defaultValue={campanhas[0]?.id ?? ""}>
              {campanhas.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectInput>
          </Field>
          <div className="md:col-span-2">
            <Field label="Arquivos (imagens, GIFs, vídeos, .zip)" htmlFor="l-files">
              <input id="l-files" type="file" name="files" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.zip" className="text-xs text-ink-soft" />
            </Field>
          </div>
          <div className="flex items-end">
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
              Analisar lote
            </button>
          </div>
        </form>
        <p className="mt-2 text-[11px] text-ink-faint">
          Análise somente leitura: originais nunca são substituídos; peças incertas/incompatíveis vão apenas para
          revisão humana; publicação exige política automática do Super Admin.
        </p>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink-soft">
          {lotes.map((l) => (
            <li key={l.id}>
              lote {l.id.slice(0, 8)} · {l.status} · {fmt(l.createdAt)}
              {" · "}
              {(() => {
                const r = l.report as { cobertura?: { organized?: unknown[]; reviewExceptions?: number; missingFormats?: unknown[] } } | null;
                return `organizadas=${r?.cobertura?.organized?.length ?? 0} exceções=${r?.cobertura?.reviewExceptions ?? 0} ausentes=${r?.cobertura?.missingFormats?.length ?? 0}`;
              })()}
            </li>
          ))}
          {lotes.length === 0 && <li className="text-ink-faint">Nenhum lote importado ainda.</li>}
        </ul>
      </section>
    </div>
  );
}

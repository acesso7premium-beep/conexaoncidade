import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { advertisers } from "@/lib/db/schema/business";
import {
  fiscalAdvertiserProfiles,
  fiscalEmissions,
  fiscalPayments,
  fiscalShares,
  fiscalConfig,
  insertionOrders,
} from "@/lib/db/schema/comercial";
import { CsrfInput } from "@/components/admin/csrf-input";
import { vencimentoStatus } from "@/lib/comercial/janela2/fiscal-portal";
import { decifrarConfig, FISCAL_CONFIG_KEYS } from "@/lib/comercial/janela2/fiscal-crypto";

export const metadata: Metadata = { title: "Painel Fiscal — Visibility Engine" };
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  preparado: "Preparado",
  enviado_emissor: "Enviado (emissor)",
  autorizada_mock: "Autorizada MOCK",
  rejeitada: "Rejeitada",
  cancelada: "Cancelada",
  erro: "Erro",
};

/**
 * PORTAL MÓDULO FISCAL (0039, DEV) — PAINEL ADMINISTRATIVO.
 * Ambiente DEV: NENHUMA emissão/cancelamento/transmissão fiscal real;
 * tudo MOCK/SIMULATED; dados exclusivamente fictícios. XML/PDF importados
 * ficam PRIVADOS (rota protegida; compartilhamento autorizado p/ contador).
 */
export default async function FiscalPage() {
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const [perfis, emissoes, vencs, shares, pis, anunciantes, configs] = await Promise.all([
    db.query.fiscalAdvertiserProfiles.findMany({ limit: 100 }),
    db.query.fiscalEmissions.findMany({ orderBy: [desc(fiscalEmissions.createdAt)], limit: 100 }),
    db.query.fiscalPayments.findMany({ limit: 300 }),
    db.query.fiscalShares.findMany({ limit: 200 }),
    db.query.insertionOrders.findMany({ orderBy: [desc(insertionOrders.createdAt)], limit: 50 }),
    db.query.advertisers.findMany({ limit: 100, columns: { id: true, name: true } }),
    db.query.fiscalConfig.findMany({ limit: 50 }),
  ]);
  const configByChave = new Map(
    configs.map((c) => [c.chave, { valor: c.valorCifrado ? (decifrarConfig(c.valorCifrado) ?? null) : c.publico, sensivel: c.valorCifrado !== null }])
  );
  const perfilByAdv = new Map(perfis.map((p) => [p.advertiserId, p]));
  const vencsByEmission = new Map<string, typeof vencs>();
  for (const v of vencs) {
    const list = vencsByEmission.get(v.emissionId) ?? [];
    list.push(v);
    vencsByEmission.set(v.emissionId, list);
  }

  const now = new Date();

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <h1 className="font-editorial text-2xl font-bold text-ink">Painel Fiscal</h1>
      <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-sm font-semibold text-amber-700">
        AMBIENTE DEV — NENHUMA emissão, cancelamento ou transmissão fiscal real. Resultados de emissão carregam
        marca MOCK/SIMULATED. Dados exclusivamente fictícios. XML/PDF privados (sem URL pública).
      </p>

      {/* CADASTRO FISCAL DE ANUNCIANTES */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Cadastro fiscal de anunciantes</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 pr-3">Anunciante</th>
                <th className="py-1.5 pr-3">CNPJ</th>
                <th className="py-1.5 pr-3">Insc. Municipal</th>
                <th className="py-1.5 pr-3">Regime</th>
                <th className="py-1.5 pr-3">Município</th>
                <th className="py-1.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {anunciantes.map((a) => {
                const p = perfilByAdv.get(a.id);
                return (
                  <tr key={a.id} className="border-b border-line/60">
                    <td className="py-1.5 pr-3 font-semibold text-ink">{a.name}</td>
                    <td className="py-1.5 pr-3 text-ink">{p?.cnpj ?? "—"}</td>
                    <td className="py-1.5 pr-3 text-ink">{p?.inscricaoMunicipal ?? "—"}</td>
                    <td className="py-1.5 pr-3 text-ink">{p?.regime ?? "—"}</td>
                    <td className="py-1.5 pr-3 text-ink">{p?.municipio ?? "—"}</td>
                    <td className="py-1.5 text-ink">{p?.status ?? "sem cadastro"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details className="mt-3 rounded-lg border border-line bg-surface p-3">
          <summary className="cursor-pointer text-sm font-bold text-ink">Cadastrar/editar perfil fiscal</summary>
          <form method="post" action="/api/v1/admin/fiscal" className="mt-2 grid gap-2 sm:grid-cols-3">
            <CsrfInput />
            <input type="hidden" name="action" value="salvar_perfil" />
            <label className="text-xs font-semibold text-ink">
              Anunciante
              <select name="advertiser_id" required className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink">
                <option value="">—</option>
                {anunciantes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-ink">
              CNPJ (14 dígitos — fictício em DEV)
              <input type="text" name="cnpj" required maxLength={18} className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="text-xs font-semibold text-ink">
              Inscrição Municipal
              <input type="text" name="inscricao_municipal" className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="text-xs font-semibold text-ink">
              Razão social
              <input type="text" name="razao_social" className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="text-xs font-semibold text-ink">
              Regime
              <select name="regime" className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink">
                <option value="">—</option>
                <option value="mei">MEI</option>
                <option value="simples_nacional">Simples Nacional</option>
                <option value="presumido">Presumido</option>
                <option value="real">Real</option>
                <option value="imune_isento">Imune/Isento</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-ink">
              Município
              <input type="text" name="municipio" className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="text-xs font-semibold text-ink sm:col-span-2">
              E-mail fiscal
              <input type="email" name="email_fiscal" className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <div className="flex items-end">
              <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">Salvar perfil</button>
            </div>
          </form>
        </details>
      </section>

      {/* PREPARAÇÃO DE EMISSÕES */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Preparar emissão a partir de PI</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-faint">
                <th className="py-1.5 pr-3">PI</th>
                <th className="py-1.5 pr-3">Competência</th>
                <th className="py-1.5 pr-3">Bruto</th>
                <th className="py-1.5 pr-3">Líquido</th>
                <th className="py-1.5">Ação</th>
              </tr>
            </thead>
            <tbody>
              {pis.map((p) => (
                <tr key={p.id} className="border-b border-line/60">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{p.piNumber} · {p.campaignName.slice(0, 40)}</td>
                  <td className="py-1.5 pr-3 text-ink">{p.competencia ?? "—"}</td>
                  <td className="py-1.5 pr-3 text-ink">{p.grossCents != null ? `R$ ${(p.grossCents / 100).toFixed(2)}` : "—"}</td>
                  <td className="py-1.5 pr-3 text-ink">{p.netContractCents != null ? `R$ ${(p.netContractCents / 100).toFixed(2)}` : "—"}</td>
                  <td className="py-1.5">
                    <form method="post" action="/api/v1/admin/fiscal">
                      <CsrfInput />
                      <input type="hidden" name="action" value="preparar_emissao" />
                      <input type="hidden" name="pi_id" value={p.id} />
                      <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">Preparar</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* EMISSÕES */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Emissões (MOCK/SIMULATED)</h2>
        {emissoes.length === 0 && <p className="mt-2 text-sm text-ink-soft">Nenhuma emissão preparada.</p>}
        <div className="mt-2 space-y-3">
          {emissoes.map((e) => {
            const vencsEmission = vencsByEmission.get(e.id) ?? [];
            return (
              <div key={e.id} className="rounded-lg border border-line bg-surface p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink">
                    {e.competencia ?? "—"} · {STATUS_LABEL[e.status] ?? e.status}
                    {e.marcaMock && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">{e.marcaMock}</span>}
                  </span>
                  <span className="text-xs text-ink-soft">
                    bruto {e.valorBrutoCents != null ? `R$ ${(e.valorBrutoCents / 100).toFixed(2)}` : "—"} ·
                    líquido {e.valorLiquidoCents != null ? `R$ ${(e.valorLiquidoCents / 100).toFixed(2)}` : "—"}
                  </span>
                </div>
                {e.protocolo && <p className="mt-1 text-xs text-ink-soft">protocolo: {e.protocolo} · chave: {e.chaveAcesso?.slice(0, 20)}…</p>}
                {e.motivo && <p className="mt-1 text-xs font-semibold text-danger">{e.motivo}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {e.status === "preparado" && (
                    <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                      <CsrfInput />
                      <input type="hidden" name="action" value="enviar_emissor" />
                      <input type="hidden" name="emission_id" value={e.id} />
                      <button type="submit" className="rounded-md bg-success px-3 py-1.5 text-xs font-bold text-white">Enviar ao emissor (MOCK)</button>
                    </form>
                  )}
                  {e.status === "preparado" && (
                    <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                      <CsrfInput />
                      <input type="hidden" name="action" value="enviar_emissor" />
                      <input type="hidden" name="emission_id" value={e.id} />
                      <input type="hidden" name="cenario" value="rejeicao" />
                      <button type="submit" className="rounded-md bg-danger px-3 py-1.5 text-xs font-bold text-white">MOCK (rejeição)</button>
                    </form>
                  )}
                  <form method="post" action="/api/v1/admin/fiscal" encType="multipart/form-data" className="flex gap-1">
                    <CsrfInput />
                    <input type="hidden" name="action" value="importar_xml" />
                    <input type="hidden" name="emission_id" value={e.id} />
                    <input type="file" name="arquivo" accept=".xml" className="text-xs text-ink" />
                    <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-xs font-bold text-ink">Importar XML</button>
                  </form>
                  <form method="post" action="/api/v1/admin/fiscal" encType="multipart/form-data" className="flex gap-1">
                    <CsrfInput />
                    <input type="hidden" name="action" value="importar_pdf" />
                    <input type="hidden" name="emission_id" value={e.id} />
                    <input type="file" name="arquivo" accept=".pdf" className="text-xs text-ink" />
                    <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-xs font-bold text-ink">Importar PDF</button>
                  </form>
                  {(e.xmlSha256 || e.pdfSha256) && (
                    <a href={`/api/v1/admin/fiscal/arquivos/${e.id}?tipo=${e.xmlSha256 ? "xml" : "pdf"}`} className="rounded-md border border-line px-3 py-1.5 text-xs font-bold text-primary">
                      Ver {e.xmlSha256 ? "XML" : "PDF"} (privado)
                    </a>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                    <CsrfInput />
                    <input type="hidden" name="action" value="registrar_vencimento" />
                    <input type="hidden" name="emission_id" value={e.id} />
                    <input type="datetime-local" name="due_at" required className="rounded-md border border-line bg-background px-2 py-1 text-xs text-ink" />
                    <button type="submit" className="rounded-md border border-line px-2 py-1 text-xs font-bold text-ink">Vencimento</button>
                  </form>
                  {vencsEmission.some((v) => v.status === "pendente") && (
                    <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                      <CsrfInput />
                      <input type="hidden" name="action" value="registrar_pagamento" />
                      <input type="hidden" name="emission_id" value={e.id} />
                      <input type="text" name="metodo" placeholder="método" className="w-28 rounded-md border border-line bg-background px-2 py-1 text-xs text-ink" />
                      <button type="submit" className="rounded-md bg-success px-2 py-1 text-xs font-bold text-white">Pagar</button>
                    </form>
                  )}
                  <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                    <CsrfInput />
                    <input type="hidden" name="action" value="compartilhar" />
                    <input type="hidden" name="emission_id" value={e.id} />
                    <input type="text" name="recipient_user_id" placeholder="userId do contador" className="w-40 rounded-md border border-line bg-background px-2 py-1 text-xs text-ink" />
                    <button type="submit" className="rounded-md border border-line px-2 py-1 text-xs font-bold text-ink">Compartilhar c/ contador</button>
                  </form>
                  {shares.filter((s) => s.emissionId === e.id && !s.revokedAt).length > 0 && (
                    <form method="post" action="/api/v1/admin/fiscal" className="flex gap-1">
                      <CsrfInput />
                      <input type="hidden" name="action" value="revogar_compartilhamento" />
                      <input type="hidden" name="emission_id" value={e.id} />
                      <button type="submit" className="rounded-md bg-danger px-2 py-1 text-xs font-bold text-white">Revogar compartilhamento</button>
                    </form>
                  )}
                </div>
                {vencsEmission.length > 0 && (
                  <p className="mt-1 text-[11px] text-ink-soft">
                    vencimentos: {vencsEmission.map((v) => `${vencimentoStatus(v.dueAt, v.paidAt, now)}${v.dueAt ? ` (${v.dueAt.toLocaleDateString("pt-BR")})` : ""}`).join(" · ")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
      {/* CONFIGURAÇÃO FISCAL (cofre cifrado) */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Configuração fiscal (emitente/certificado/credenciamento/contador)</h2>
        <p className="mt-1 text-[11px] text-ink-soft">
          Valores sensíveis são CIFRADOS (AES-256-GCM; chave fora do banco). A CHAVE PRIVADA do certificado
          NUNCA é armazenada aqui — apenas metadados (alias/serial). Em produção, sem FISCAL_SECRET a
          gravação de sensíveis é recusada (fail closed). Parâmetros do contador exigem forma válida.
        </p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-faint">
              <th className="py-1.5 pr-3">Chave</th>
              <th className="py-1.5 pr-3">Valor atual</th>
              <th className="py-1.5">Proteção</th>
            </tr>
          </thead>
          <tbody>
            {FISCAL_CONFIG_KEYS.map((k) => {
              const c = configByChave.get(k);
              const valor = c?.valor ?? null;
              const exibido = c?.sensivel && valor ? `${valor.slice(0, 2)}•••• (mascarado)` : valor ?? "—";
              return (
                <tr key={k} className="border-b border-line/60">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{k}</td>
                  <td className="py-1.5 pr-3 text-ink">{exibido}</td>
                  <td className="py-1.5 text-ink">{c?.sensivel ? "cifrado AES-256-GCM" : "público"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <details className="mt-3 rounded-lg border border-line bg-surface p-3">
          <summary className="cursor-pointer text-sm font-bold text-ink">Editar configuração</summary>
          <form method="post" action="/api/v1/admin/fiscal" className="mt-2 grid gap-2 sm:grid-cols-2">
            <CsrfInput />
            <input type="hidden" name="action" value="salvar_config" />
            <label className="text-xs font-semibold text-ink">
              Chave
              <select name="chave" required className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink">
                {FISCAL_CONFIG_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-ink">
              Valor {`(parametros_contador = JSON {"codigo_servico":"1706","aliquota_iss":"3.00","validado_em":"…","validado_por":"contador"})`}
              <input type="text" name="valor" required className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink" />
            </label>
            <div className="flex items-end sm:col-span-2">
              <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">Salvar (cifra automaticamente o que for sensível)</button>
            </div>
          </form>
        </details>
      </section>
    </div>
  );
}

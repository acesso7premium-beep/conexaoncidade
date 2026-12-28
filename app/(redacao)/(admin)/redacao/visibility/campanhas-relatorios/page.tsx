import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  insertionOrders,
  fiscalDocuments,
  documentaryChecks,
  channels,
  evidenceCaptures,
  reportDrafts,
  channelSnapshots,
} from "@/lib/db/schema/comercial";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, TextInput } from "@/components/admin/field";
import { formatBRL } from "@/lib/comercial/janela2/fiscal";

export const metadata: Metadata = { title: "Campanhas e Relatórios — Publicidade" };
export const dynamic = "force-dynamic";

/**
 * PRT 020 ADENDO 003 (JANELA 2) — CENTRAL DE PUBLICIDADE E PRESTAÇÃO
 * DE CONTAS. PI (rascunho), NF + conferência documental (REF-01..05),
 * canais/snapshots congelados, evidências classificadas e rascunhos
 * de relatórios. Nenhuma emissão fiscal, cobrança ou envio real.
 */
export default async function CampanhasRelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { erro, ok } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const [pis, fiscais, checks, canais, evidencias, relatorios, snaps] = await Promise.all([
    db.query.insertionOrders.findMany({ orderBy: [desc(insertionOrders.createdAt)], limit: 50 }),
    db.query.fiscalDocuments.findMany({ orderBy: [desc(fiscalDocuments.createdAt)], limit: 50 }),
    db.query.documentaryChecks.findMany({ orderBy: [desc(documentaryChecks.createdAt)], limit: 50 }),
    db.query.channels.findMany({ orderBy: [desc(channels.createdAt)], limit: 50 }),
    db.query.evidenceCaptures.findMany({ orderBy: [desc(evidenceCaptures.createdAt)], limit: 50 }),
    db.query.reportDrafts.findMany({ orderBy: [desc(reportDrafts.createdAt)], limit: 50 }),
    db.query.channelSnapshots.findMany({ orderBy: [desc(channelSnapshots.collectedAt)], limit: 50 }),
  ]);

  const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="font-editorial text-2xl font-bold text-ink">Campanhas e Relatórios — Publicidade</h1>
      {erro && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {ok && <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{ok}</p>}

      {/* PI */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Pedidos de Inserção (PI) — número preservado como string</h2>
        <form method="post" action="/api/v1/admin/ads/pi" className="mt-2 grid gap-3 md:grid-cols-6">
          <CsrfInput />
          <Field label="Número do PI *" htmlFor="pi-n"><TextInput id="pi-n" name="pi_number" placeholder="ex.: 269.17" required /></Field>
          <Field label="Revisão" htmlFor="pi-r"><TextInput id="pi-r" name="revision" /></Field>
          <Field label="Campanha *" htmlFor="pi-c"><TextInput id="pi-c" name="campaign_name" required /></Field>
          <Field label="Anunciante" htmlFor="pi-a"><TextInput id="pi-a" name="advertiser_name" /></Field>
          <Field label="Agência" htmlFor="pi-g"><TextInput id="pi-g" name="agency_name" /></Field>
          <Field label="Contrato" htmlFor="pi-ct"><TextInput id="pi-ct" name="contract_ref" placeholder="ex.: 055/2024" /></Field>
          <Field label="Início" htmlFor="pi-i"><TextInput id="pi-i" name="period_start" type="date" /></Field>
          <Field label="Fim" htmlFor="pi-f"><TextInput id="pi-f" name="period_end" type="date" /></Field>
          <Field label="Competência" htmlFor="pi-co"><TextInput id="pi-co" name="competencia" placeholder="01/2026" /></Field>
          <Field label="Vencimento" htmlFor="pi-v"><TextInput id="pi-v" name="due_date" type="date" /></Field>
          <Field label="Valor bruto (R$)" htmlFor="pi-b"><TextInput id="pi-b" name="gross_cents" placeholder="3750,00" /></Field>
          <Field label="Comissão (R$)" htmlFor="pi-cm"><TextInput id="pi-cm" name="commission_cents" placeholder="750,00" /></Field>
          <Field label="Líquido contratado (R$)" htmlFor="pi-l"><TextInput id="pi-l" name="net_contract_cents" placeholder="3000,00" /></Field>
          <Field label="SHA-256 do PDF original" htmlFor="pi-h"><TextInput id="pi-h" name="doc_sha256" placeholder="hash completo" /></Field>
          <div className="col-span-full">
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">Cadastrar PI (rascunho)</button>
          </div>
        </form>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink-soft">
          {pis.slice(0, 12).map((p) => (
            <li key={p.id}>
              {p.piNumber}{p.revision ? ` rev.${p.revision}` : ""} · {p.campaignName} · {p.advertiserName ?? "—"} ·{" "}
              {fmt(p.periodStart)}→{fmt(p.periodEnd)} · bruto {formatBRL(p.grossCents)} · líquido {formatBRL(p.netContractCents)} · [{p.status}]
            </li>
          ))}
          {pis.length === 0 && <li className="text-ink-faint">Nenhum PI cadastrado.</li>}
        </ul>
      </section>

      {/* NF + conferência */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Nota fiscal original + conferência documental</h2>
        <form method="post" action="/api/v1/admin/ads/fiscal" className="mt-2 grid gap-3 md:grid-cols-6">
          <CsrfInput />
          <Field label="PI" htmlFor="nf-pi">
            <select id="nf-pi" name="pi_id" defaultValue={pis[0]?.id ?? ""} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {pis.map((p) => <option key={p.id} value={p.id}>{p.piNumber} · {p.campaignName}</option>)}
            </select>
          </Field>
          <Field label="Número NF *" htmlFor="nf-n"><TextInput id="nf-n" name="number" required /></Field>
          <Field label="Competência" htmlFor="nf-c"><TextInput id="nf-c" name="competencia" /></Field>
          <Field label="Emissão" htmlFor="nf-e"><TextInput id="nf-e" name="issued_at" type="date" /></Field>
          <Field label="Discriminação" htmlFor="nf-d"><TextInput id="nf-d" name="description" /></Field>
          <Field label="Líquido fiscal (R$)" htmlFor="nf-l"><TextInput id="nf-l" name="net_fiscal_cents" placeholder="2940,00" /></Field>
          <Field label="Bruto NF (R$)" htmlFor="nf-b"><TextInput id="nf-b" name="gross_cents" placeholder="3000,00" /></Field>
          <Field label="SHA-256 NF original" htmlFor="nf-h"><TextInput id="nf-h" name="doc_sha256" /></Field>
          <div className="col-span-full">
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">Registrar NF + conferir</button>
          </div>
        </form>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink-soft">
          {checks.slice(0, 10).map((c) => (
            <li key={c.id}>
              <b className={c.severity === "alta" ? "text-danger" : "text-ink"}>{c.code}</b> ({c.severity}) · {c.status}
            </li>
          ))}
          {checks.length === 0 && <li className="text-ink-faint">Nenhuma divergência registrada.</li>}
        </ul>
      </section>

      {/* Canais + evidências + relatórios */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="font-bold text-ink">Canais e snapshots (congelados após aprovação)</h2>
          <form method="post" action="/api/v1/admin/ads/canais" className="mt-2 grid gap-2">
            <CsrfInput />
            <input type="hidden" name="action" value="cadastrar_canal" />
            <div className="grid grid-cols-2 gap-2">
              <TextInput name="name" placeholder="Nome do canal" required />
              <TextInput name="kind" placeholder="whatsapp|instagram|portal…" required />
            </div>
            <button type="submit" className="rounded-md bg-surface-strong px-3 py-1.5 text-xs font-bold text-ink-soft hover:bg-surface">Cadastrar canal</button>
          </form>
          <ul className="mt-2 space-y-1 font-mono text-[10px] text-ink-faint">
            {canais.slice(0, 8).map((c) => <li key={c.id}>{c.name} ({c.kind}) · {c.metricName ?? "—"}</li>)}
            {snaps.length > 0 && <li className="text-ink-soft">snapshots: {snaps.length} (aprovados não sobrescrevem)</li>}
          </ul>
        </div>

        <div className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="font-bold text-ink">Evidências (classificação por origem)</h2>
          <form method="post" action="/api/v1/admin/ads/evidencias" className="mt-2 grid gap-2">
            <CsrfInput />
            <select name="kind" defaultValue="MANUAL_DECLARADA" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {["CONTEMPORANEA_AUTOMATICA", "MANUAL_DECLARADA", "LEGADO_IMPORTADO", "RECONSTRUCAO", "PENDENTE", "AUSENTE", "REJEITADA"].map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <select name="pi_id" defaultValue={pis[0]?.id ?? ""} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {pis.map((p) => <option key={p.id} value={p.id}>{p.piNumber}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <TextInput name="declared_at" type="datetime-local" placeholder="Data declarada" />
              <TextInput name="url" placeholder="URL (opcional)" />
            </div>
            <button type="submit" className="rounded-md bg-surface-strong px-3 py-1.5 text-xs font-bold text-ink-soft hover:bg-surface">Registrar evidência</button>
          </form>
          <ul className="mt-2 space-y-1 font-mono text-[10px] text-ink-faint">
            {evidencias.slice(0, 6).map((e) => (
              <li key={e.id}>{e.classification} · {fmt(e.declaredAt)} · slot {e.slotNumber ?? "—"}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Relatórios */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Relatórios (rascunhos; congelamento após aprovação)</h2>
        <form method="post" action="/api/v1/admin/ads/relatorios" className="mt-2 grid gap-3 md:grid-cols-6">
          <CsrfInput />
          <Field label="Tipo" htmlFor="r-t">
            <select id="r-t" name="kind" defaultValue="comprovante" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {["comprovante", "analytics", "desempenho", "dossie"].map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="Modo" htmlFor="r-m">
            <select id="r-m" name="mode" defaultValue="manual" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {["manual", "hibrido", "automatico"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="PI" htmlFor="r-pi">
            <select id="r-pi" name="pi_id" defaultValue={pis[0]?.id ?? ""} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink">
              {pis.map((p) => <option key={p.id} value={p.id}>{p.piNumber}</option>)}
            </select>
          </Field>
          <Field label="Usuários" htmlFor="r-u"><TextInput id="r-u" name="metrica_usuarios" placeholder="2692" /></Field>
          <Field label="Visualizações" htmlFor="r-v"><TextInput id="r-v" name="metrica_visualizacoes" placeholder="3164" /></Field>
          <Field label="Sessões" htmlFor="r-s"><TextInput id="r-s" name="metrica_sessoes" placeholder="2999" /></Field>
          <div className="col-span-full">
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">Criar rascunho</button>
          </div>
        </form>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink-soft">
          {relatorios.slice(0, 10).map((r) => (
            <li key={r.id}>
              {r.kind} ({r.mode}) · {r.title} · {r.frozen ? "CONGELADO" : "rascunho"} · {fmt(r.createdAt)}
            </li>
          ))}
          {relatorios.length === 0 && <li className="text-ink-faint">Nenhum relatório ainda.</li>}
        </ul>
      </section>
    </div>
  );
}

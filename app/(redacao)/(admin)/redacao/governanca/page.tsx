/**
 * PRT 015 — Central de Governança (Super Admin): aprovações, pendências,
 * autorizações, notificações e decisões administrativas. Dados REAIS do banco.
 */
"use client";

import { useCallback, useEffect, useState } from "react";

type Item = {
  id: string; tipo: string; titulo: string; descricao: string | null;
  modulo: string; prtOrigem: string | null; prioridade: string; estado: string;
  criadoEm: string; decididoPor: string | null; decididoEm: string | null;
};

const ESTADOS_DECISAO = ["RESOLVIDA", "HOMOLOGADA", "REPROVADA", "CORRECAO_SOLICITADA", "ARQUIVADA", "REABERTA", "EM_EXECUCAO"];
const COR_ESTADO: Record<string, string> = {
  ABERTA: "bg-slate-100 text-slate-800", EM_EXECUCAO: "bg-blue-100 text-blue-900",
  PENDENTE_VALIDACAO_HUMANA: "bg-amber-100 text-amber-900", PENDENTE_AUTORIZACAO: "bg-purple-100 text-purple-900",
  RESOLVIDA: "bg-green-100 text-green-900", HOMOLOGADA: "bg-emerald-100 text-emerald-900",
  REPROVADA: "bg-red-100 text-red-900", CORRECAO_SOLICITADA: "bg-orange-100 text-orange-900",
};

export default function GovernancaPage() {
  const [itens, setItens] = useState<Item[]>([]);
  const [filtroTipo, setFiltroTipo] = useState("pendencia");
  const [erro, setErro] = useState("");
  const [justificativa, setJustificativa] = useState<Record<string, string>>({});
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [saude, setSaude] = useState<Record<string, unknown> | null>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/governanca?tipo=${filtroTipo}`);
      if (!r.ok) { setErro(`Acesso negado (${r.status}) — perfil administrativo necessário.`); return; }
      setItens(((await r.json()) as { itens: Item[] }).itens);
      fetch("/api/v1/governanca/saude").then((r2) => r2.json()).then((j) => setSaude(j as Record<string, unknown>)).catch(() => undefined);
    } catch (e) {
      setErro(String(e));
    }
  }, [filtroTipo]);

  useEffect(() => { void carregar(); }, [carregar]);

  const decidir = async (id: string, estado: string) => {
    await fetch(`/api/v1/governanca/${id}/decisao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado, justificativa: justificativa[id] ?? "" }),
    });
    await carregar();
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-xl font-bold text-ink">Central de Governança</h1>
      <p className="text-sm text-ink-faint">
        Aprovações, pendências, autorizações e decisões administrativas — dados reais, auditoria registrada.
      </p>
      {erro && <p className="mt-2 rounded bg-red-100 p-2 text-sm text-red-900" role="alert">{erro}</p>}
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Tipos de item">
        {(["pendencia", "aprovacao", "autorizacao", "notificacao", "decisao", "peca"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={filtroTipo === t}
            className={`rounded px-3 py-1 text-sm font-semibold ${filtroTipo === t ? "bg-black text-primary" : "bg-surface text-ink-faint hover:bg-black/10"}`}
            onClick={() => setFiltroTipo(t)}>
            {t === "pendencia" ? "Pendências" : t === "aprovacao" ? "Aprovações" : t === "autorizacao" ? "Autorizações" : t === "notificacao" ? "Notificações" : t === "decisao" ? "Decisões" : "Peças"}
          </button>
        ))}
      </div>
      {saude && (
        <div className="mt-4 rounded border border-black/10 bg-surface p-3 text-sm" aria-label="Saúde do ecossistema">
          <h2 className="font-semibold text-ink">Saúde do Ecossistema</h2>
          <p className="text-ink-faint">
            Coletado: {String(saude.coletado_em ?? "—")} · Disco raiz (VPS, KB usado): {String(saude.disco_raiz_kb_usado ?? "indisponível")} ·
            Serviços: portal {String((saude.servicos as Record<string, unknown> | undefined)?.portal ?? "indisponível")} ·
            sites {String((saude.servicos as Record<string, unknown> | undefined)?.sites ?? "indisponível")} ·
            Conexão ID {String((saude.servicos as Record<string, unknown> | undefined)?.conexao_id ?? "indisponível")} ·
            Pendências abertas: {String(saude.pendencias_abertas)} · Autorizações expiradas ativas: {String(saude.autorizacoes_expiradas_ativas)}
          </p>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" aria-label="Selecionar todos os itens visíveis"
            checked={selecionados.length === itens.length && itens.length > 0}
            onChange={(e) => setSelecionados(e.target.checked ? itens.map((i) => i.id) : [])} />
          Todos
        </label>
        {selecionados.length > 0 && (
          <>
            <span className="text-xs font-semibold">{selecionados.length} selecionado(s)</span>
            {(["HOMOLOGADA", "RESOLVIDA", "REPROVADA", "CORRECAO_SOLICITADA"] as const).map((est) => (
              <button key={est} className="rounded bg-black px-2 py-1 text-xs font-bold text-primary"
                onClick={async () => {
                  await fetch("/api/v1/governanca/lote", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ids: selecionados, estado: est }),
                  });
                  setSelecionados([]);
                  await carregar();
                }}>
                {est} (lote)
              </button>
            ))}
          </>
        )}
      </div>
      <ul className="mt-4 space-y-2" aria-label="Itens de governança">
        {itens.map((i) => (
          <li key={i.id} className="rounded border border-black/10 bg-surface p-3">
            <input type="checkbox" aria-label={`Selecionar: ${i.titulo}`} className="mr-1"
              checked={selecionados.includes(i.id)}
              onChange={(e) => setSelecionados((sel) => e.target.checked ? [...sel, i.id] : sel.filter((x) => x !== i.id))} />
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-xs font-bold ${COR_ESTADO[i.estado] ?? "bg-slate-100"}`}>{i.estado}</span>
              <span className="text-xs font-semibold uppercase text-ink-faint">{i.prioridade}</span>
              <span className="text-xs text-ink-faint">{i.modulo}{i.prtOrigem ? ` · ${i.prtOrigem}` : ""}</span>
            </div>
            <h2 className="mt-1 font-semibold text-ink">{i.titulo}</h2>
            {i.descricao && <p className="mt-1 text-sm text-ink-faint">{i.descricao}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                aria-label={`Justificativa para ${i.titulo}`}
                className="min-w-52 flex-1 rounded border border-black/15 bg-white px-2 py-1 text-sm"
                placeholder="Justificativa (opcional)"
                value={justificativa[i.id] ?? ""}
                onChange={(e) => setJustificativa((j) => ({ ...j, [i.id]: e.target.value }))}
              />
              <select aria-label={`Decisão para ${i.titulo}`} className="rounded border border-black/15 bg-white px-2 py-1 text-sm"
                onChange={(e) => { if (e.target.value) void decidir(i.id, e.target.value); e.target.value = ""; }}>
                <option value="">Decidir…</option>
                {ESTADOS_DECISAO.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {i.decididoEm && <span className="text-xs text-ink-faint">decidido em {new Date(i.decididoEm).toLocaleString("pt-BR")}</span>}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

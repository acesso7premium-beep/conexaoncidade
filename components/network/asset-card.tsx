"use client";

/**
 * D3 — Card de ativo do participante: status + ativação com ACEITE
 * explícito das regras (termos versionados registrados no backend).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Asset {
  id: string;
  kind: string;
  name: string;
  slug: string;
  status: string;
  activatedAt: Date | null;
  publicIdentity: Record<string, unknown>;
}

const KIND_LABELS: Record<string, string> = {
  miniportal: "Miniportal de notícias",
  achadinhos: "Achadinhos",
  vejai: "Site pessoal Vejaí",
  blog: "Blog de monetização",
};

export function AssetCard({ asset }: { asset: Asset }) {
  const router = useRouter();
  const [aceite, setAceite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const brand = (asset.publicIdentity?.brand as string) ?? null;
  const ativo = asset.status === "ativo";

  async function ativar() {
    if (!aceite) {
      setMsg("Marque o aceite das regras para ativar.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/v1/network/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ativar", termsVersion: "regras-ativos-v1" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error?.message ?? "Falha ao ativar.");
      } else {
        setMsg("Ativo publicado com sucesso.");
        router.refresh();
      }
    } catch {
      setMsg("Erro de rede ao ativar.");
    } finally {
      setBusy(false);
    }
  }

  async function arquivar() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/v1/network/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "arquivar" }),
      });
      if (!res.ok) {
        const data = await res.json();
        setMsg(data?.error?.message ?? "Falha ao arquivar.");
      } else {
        setMsg("Ativo arquivado (reversível).");
        router.refresh();
      }
    } catch {
      setMsg("Erro de rede.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-xl border border-line bg-background p-4 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        {KIND_LABELS[asset.kind] ?? asset.kind}
      </p>
      <h2 className="mt-1 font-editorial text-lg font-bold text-ink">
        {asset.kind === "miniportal" ? brand ?? asset.name : asset.name}
      </h2>
      {asset.kind === "miniportal" && brand && (
        <p className="text-xs text-ink-soft">
          Marca editorial independente — identidade pública sem dados pessoais.
        </p>
      )}
      <p className="mt-2 text-xs text-ink-soft">
        Status: <span className="font-semibold text-ink">{asset.status}</span>
        {ativo && asset.activatedAt ? " · publicado" : ""}
      </p>

      {!ativo && asset.status !== "arquivado" && (
        <div className="mt-3 space-y-2">
          <label className="flex items-start gap-2 text-xs text-ink-soft">
            <input
              type="checkbox"
              checked={aceite}
              onChange={(e) => setAceite(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Declaro que li e aceito as regras da rede (termos v1) e que a identidade
              pública respeita a política de privacidade.
            </span>
          </label>
          <button
            onClick={ativar}
            disabled={busy}
            className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Processando…" : "Ativar publicação"}
          </button>
        </div>
      )}
      {ativo && (
        <button
          onClick={arquivar}
          disabled={busy}
          className="mt-3 rounded-lg border border-danger/40 px-3 py-2 text-xs font-bold text-danger hover:bg-danger/10 disabled:opacity-50"
        >
          Arquivar (reversível)
        </button>
      )}
      {msg && (
        <p role="status" className="mt-2 text-xs font-semibold text-ink-soft">
          {msg}
        </p>
      )}
    </article>
  );
}

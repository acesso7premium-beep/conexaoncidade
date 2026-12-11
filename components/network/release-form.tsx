"use client";

/**
 * C4 §14 — Editor de releases (painel institucional).
 * Formulário funcional: título, subtítulo, texto, categorias, embargo.
 * Salvamento automático de rascunho (localStorage) + envio à API.
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const RASCUNHO_KEY = "rede-release-rascunho";

export function ReleaseForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [body, setBody] = useState("");
  const [categories, setCategories] = useState("");
  const [embargo, setEmbargo] = useState("");
  const [institutionId, setInstitutionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  /* Restauração pós-hidratação do rascunho (localStorage indisponível no
     SSR — por isso o efeito, e não inicializador síncrono). */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RASCUNHO_KEY);
      if (saved) {
        const d = JSON.parse(saved) as Record<string, string>;
        setTitle(d.title ?? "");
        setSubtitle(d.subtitle ?? "");
        setBody(d.body ?? "");
        setCategories(d.categories ?? "");
      }
    } catch {
      /* rascunho indisponível */
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const autosave = useCallback(() => {
    try {
      localStorage.setItem(
        RASCUNHO_KEY,
        JSON.stringify({ title, subtitle, body, categories, at: Date.now() })
      );
    } catch {
      /* sem armazenamento */
    }
  }, [title, subtitle, body, categories]);

  useEffect(() => {
    const t = setTimeout(autosave, 600);
    return () => clearTimeout(t);
  }, [autosave]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim() || !institutionId.trim()) {
      setFeedback({ ok: false, msg: "Preencha instituição, título e texto." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/network/releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionId,
          title,
          subtitle: subtitle || null,
          body,
          categories: categories
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean),
          embargoUntil: embargo || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data?.error?.message ?? "Falha ao criar release." });
      } else {
        setFeedback({ ok: true, msg: `Release criado (status ${data.release?.status ?? "rascunho"}).` });
        setTitle("");
        setSubtitle("");
        setBody("");
        setCategories("");
        setEmbargo("");
        try {
          localStorage.removeItem(RASCUNHO_KEY);
        } catch {
          /* sem armazenamento */
        }
        router.refresh();
      }
    } catch {
      setFeedback({ ok: false, msg: "Erro de rede ao criar release." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-line bg-background p-4 shadow-card"
    >
      <h2 className="text-sm font-bold text-ink">Novo release</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-xs font-semibold text-ink-soft">
          Instituição (ID do ambiente)
          <input
            value={institutionId}
            onChange={(e) => setInstitutionId(e.target.value)}
            placeholder="UUID da instituição (seed TESTE)"
            className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            required
          />
        </label>
        <label className="block text-xs font-semibold text-ink-soft">
          Embargo (até — opcional)
          <input
            type="datetime-local"
            value={embargo}
            onChange={(e) => setEmbargo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>
      </div>
      <label className="block text-xs font-semibold text-ink-soft">
        Título
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          required
        />
      </label>
      <label className="block text-xs font-semibold text-ink-soft">
        Subtítulo
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        />
      </label>
      <label className="block text-xs font-semibold text-ink-soft">
        Texto original (preservado integralmente)
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          required
        />
      </label>
      <label className="block text-xs font-semibold text-ink-soft">
        Categorias (separadas por vírgula)
        <input
          value={categories}
          onChange={(e) => setCategories(e.target.value)}
          placeholder="saude, utilidade-publica"
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        />
      </label>
      {feedback && (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-xs font-semibold ${
            feedback.ok
              ? "border border-success/40 bg-success/10 text-success"
              : "border border-danger/40 bg-danger/10 text-danger"
          }`}
        >
          {feedback.msg}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Criando…" : "Criar release"}
      </button>
    </form>
  );
}

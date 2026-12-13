"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface TerritoryOption {
  id: string;
  name: string;
  ibgeCode: string | null;
}

export function TenantForm({ territories }: { territories: TerritoryOption[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? ""),
      slug: String(form.get("slug") ?? "").toLowerCase(),
      territoryId: form.get("territoryId") || null,
      domain: form.get("domain") || null,
      licenseEndsAt: form.get("licenseEndsAt") || null,
    };
    const res = await fetch("/api/v1/admin/network/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) {
      router.push("/redacao/network/tenants");
      router.refresh();
    } else {
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(data?.error?.message ?? "Falha ao criar tenant.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-4 rounded-lg border border-line bg-surface p-4">
      <label className="block text-sm">
        <span className="font-bold text-ink">Nome do tenant *</span>
        <input
          name="name"
          required
          placeholder="Ex.: Portal Osasco"
          className="mt-1 w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink"
        />
      </label>
      <label className="block text-sm">
        <span className="font-bold text-ink">Slug * (2–48, minúsculas e hífen)</span>
        <input
          name="slug"
          required
          pattern="[a-z0-9-]{2,48}"
          placeholder="osasco"
          className="mt-1 w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink"
        />
      </label>
      <label className="block text-sm">
        <span className="font-bold text-ink">Território (obrigatório) *</span>
        <select name="territoryId" required className="mt-1 w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink">
          <option value="">Selecione…</option>
          {territories.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.ibgeCode ? ` (${t.ibgeCode})` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="font-bold text-ink">Domínio (opcional; entra como pendente de verificação)</span>
        <input name="domain" placeholder="osasco.conexaonacidade.com.br" className="mt-1 w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
      </label>
      <label className="block text-sm">
        <span className="font-bold text-ink">Licença até (opcional)</span>
        <input name="licenseEndsAt" type="date" className="mt-1 w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
      </label>
      {error && <p className="rounded bg-red-100 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
      <p className="text-xs text-ink-soft">
        Novos tenants entram em <strong>homologação</strong>. Publicação/ativação exige operação autorizada.
      </p>
      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-primary-dark disabled:opacity-60"
      >
        {saving ? "Criando…" : "Criar tenant em homologação"}
      </button>
    </form>
  );
}

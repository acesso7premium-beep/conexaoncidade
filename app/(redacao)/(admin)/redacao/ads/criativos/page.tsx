import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adCreatives } from "@/lib/db/schema/business";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput, TextArea } from "@/components/admin/field";

export const metadata: Metadata = { title: "Criativos — Conexão Ads" };
export const dynamic = "force-dynamic";

/** CRIATIVOS (seções 37-40) — upload validado + native + responsivo. */
export default async function CriativosPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criado?: string }>;
}) {
  const { erro, criado } = await searchParams;
  const db = getDb();
  const [creatives, campaigns] = db
    ? await Promise.all([
        db.query.adCreatives.findMany({ orderBy: [desc(adCreatives.createdAt)] }),
        db.query.adCampaigns.findMany({ orderBy: [desc(adCampaigns.createdAt)] }),
      ])
    : [[], []];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Criativos</h1>
      {erro && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {criado && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">Criativo cadastrado e validado.</p>}

      <form method="post" action="/api/v1/admin/ads/criativos" encType="multipart/form-data" className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <CsrfInput />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Campanha *" htmlFor="creative-campaign">
            <SelectInput id="creative-campaign" name="campaign_id" required defaultValue="">
              <option value="">— Selecione —</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectInput>
          </Field>
          <Field label="Nome" htmlFor="creative-name">
            <TextInput id="creative-name" name="name" placeholder="Banner 970x250 — versão A" />
          </Field>
          <Field label="Tipo" htmlFor="creative-type">
            <SelectInput id="creative-type" name="type" defaultValue="banner">
              <option value="banner">Banner (imagem)</option>
              <option value="native">Native (Conexão Destaque)</option>
              <option value="video">Vídeo</option>
            </SelectInput>
          </Field>
          <Field label="Viewport" htmlFor="creative-viewport" hint="Responsivo: envie vários criativos (desktop/tablet/mobile) — o motor seleciona o compatível.">
            <SelectInput id="creative-viewport" name="viewport" defaultValue="all">
              <option value="all">Todos</option>
              <option value="desktop">Desktop</option>
              <option value="tablet">Tablet</option>
              <option value="mobile">Mobile</option>
            </SelectInput>
          </Field>
          <Field label="Largura (px)" htmlFor="creative-width">
            <TextInput id="creative-width" name="width" type="number" min={0} placeholder="970" />
          </Field>
          <Field label="Altura (px)" htmlFor="creative-height">
            <TextInput id="creative-height" name="height" type="number" min={0} placeholder="250" />
          </Field>
          <Field label="Arquivo" htmlFor="creative-file" hint="JPEG, PNG, WebP ou GIF — até 3 MB." className="md:col-span-2">
            <input id="creative-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="mt-1 block w-full text-sm text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-bold file:text-white hover:file:bg-primary-dark" />
          </Field>
          <Field label="Texto (alt)" htmlFor="creative-alt">
            <TextInput id="creative-alt" name="alt" placeholder="Texto exibido no native/fallback" />
          </Field>
          <Field label="CTA" htmlFor="creative-cta">
            <TextInput id="creative-cta" name="cta" placeholder="Saiba mais" />
          </Field>
        </div>
        <button type="submit" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">
          Cadastrar criativo
        </button>
      </form>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {creatives.map((creative) => (
          <article key={creative.id} className="rounded-xl border border-line bg-background p-4 shadow-card">
            <p className="text-xs font-bold uppercase text-primary-dark">{creative.type} · {creative.viewport}</p>
            <p className="mt-1 truncate text-sm font-semibold text-ink">{creative.name}</p>
            {creative.fileUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- criativo cadastrado
              <img src={creative.fileUrl} alt={creative.alt ?? ""} loading="lazy" className="mt-2 max-h-24 rounded-lg border border-line object-contain" />
            )}
            {creative.width && creative.height && (
              <p className="mt-1 text-xs tabular-nums text-ink-faint">{creative.width}x{creative.height}</p>
            )}
          </article>
        ))}
        {creatives.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-ink-faint">Nenhum criativo ainda.</p>
        )}
      </div>
    </div>
  );
}

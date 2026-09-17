import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adProducts, adSlots, advertisers } from "@/lib/db/schema/business";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput } from "@/components/admin/field";
import { cities } from "@/lib/config";

export const metadata: Metadata = { title: "Campanhas — Conexão Ads" };
export const dynamic = "force-dynamic";

/** CAMPANHAS (seções 35/36/48) — segmentação completa por cidade/editoria/dispositivo. */
export default async function CampanhasPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criado?: string }>;
}) {
  const { erro, criado } = await searchParams;
  const db = getDb();
  const [campaigns, advertisersRows, products, slots] = db
    ? await Promise.all([
        db.query.adCampaigns.findMany({ orderBy: [desc(adCampaigns.createdAt)] }),
        db.query.advertisers.findMany({ orderBy: [advertisers.name] }),
        db.query.adProducts.findMany({ orderBy: [adProducts.name] }),
        db.query.adSlots.findMany({ orderBy: [adSlots.code] }),
      ])
    : [[], [], [], []];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Campanhas</h1>
      </div>
      {erro && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {criado && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">Campanha criada — adicione os criativos em Criativos.</p>}

      <form method="post" action="/api/v1/admin/ads/campanhas" className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <CsrfInput />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nome da campanha *" htmlFor="campaign-name">
            <TextInput id="campaign-name" name="name" required />
          </Field>
          <Field label="Anunciante" htmlFor="campaign-advertiser">
            <SelectInput id="campaign-advertiser" name="advertiser_id" defaultValue="">
              <option value="">— Selecione —</option>
              {advertisersRows.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Produto" htmlFor="campaign-product">
            <SelectInput id="campaign-product" name="product_id" defaultValue="">
              <option value="">— Selecione —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Modelo comercial" htmlFor="campaign-model">
            <SelectInput id="campaign-model" name="model" defaultValue="periodo_fixo">
              <option value="periodo_fixo">Período fixo</option>
              <option value="cpm">CPM</option>
              <option value="cpc">CPC</option>
              <option value="patrocinio">Patrocínio</option>
              <option value="pacote">Pacote</option>
            </SelectInput>
          </Field>
          <Field label="Início" htmlFor="campaign-starts">
            <TextInput id="campaign-starts" name="starts_at" type="datetime-local" />
          </Field>
          <Field label="Término" htmlFor="campaign-ends">
            <TextInput id="campaign-ends" name="ends_at" type="datetime-local" />
          </Field>
          <Field label="Cidades (slugs separados por vírgula)" htmlFor="campaign-cities" hint="vazio = todas; ex.: cotia, itapevi, osasco">
            <TextInput id="campaign-cities" name="cities" placeholder="cotia" list="ads-cidades" />
            <datalist id="ads-cidades">
              {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </datalist>
          </Field>
          <Field label="Editorias (slugs separados por vírgula)" htmlFor="campaign-categories" hint="vazio = todas; ex.: saude, educacao">
            <TextInput id="campaign-categories" name="categories" />
          </Field>
          <Field label="Dispositivos" htmlFor="campaign-devices">
            <div className="mt-1 space-y-1 text-sm">
              {["desktop", "tablet", "mobile"].map((device) => (
                <label key={device} className="flex items-center gap-2 font-semibold text-ink">
                  <input type="checkbox" name="devices" value={device} className="size-4 accent-[#f97316]" />
                  {device === "desktop" ? "Desktop" : device === "tablet" ? "Tablet" : "Mobile"}
                </label>
              ))}
            </div>
          </Field>
          <Field label="URL de destino" htmlFor="campaign-url">
            <TextInput id="campaign-url" name="url_target" inputMode="url" />
          </Field>
          <Field label="WhatsApp (CTA)" htmlFor="campaign-whatsapp">
            <TextInput id="campaign-whatsapp" name="whatsapp" placeholder="5511912345678" />
          </Field>
          <Field label="Frequency cap (impressões/sessão/24h)" htmlFor="campaign-freq" hint="0 = sem limite">
            <TextInput id="campaign-freq" name="frequency_cap" type="number" min={0} defaultValue={0} />
          </Field>
          <Field label="Posições" htmlFor="campaign-slots">
            <div className="mt-1 grid max-h-40 grid-cols-2 gap-1 overflow-y-auto text-sm">
              {slots.map((slot) => (
                <label key={slot.id} className="flex items-center gap-2 font-semibold text-ink">
                  <input type="checkbox" name="slots" value={slot.code} className="size-4 accent-[#f97316]" />
                  <span className="font-mono text-xs">{slot.code}</span>
                </label>
              ))}
            </div>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" name="exclusive" className="size-4 accent-[#f97316]" />
          Exclusiva (um anunciante ocupa a posição no período)
        </label>
        <button type="submit" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">
          Criar campanha
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Campanha</th>
              <th className="px-4 py-3 font-bold">Status</th>
              <th className="px-4 py-3 font-bold">Período</th>
              <th className="px-4 py-3 font-bold">Segmentação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {campaigns.map((campaign) => {
              const targeting = campaign.targeting as { cities?: string[]; categories?: string[]; devices?: string[] } | null;
              return (
                <tr key={campaign.id} className="hover:bg-surface/60">
                  <td className="px-4 py-3 font-semibold text-ink">{campaign.name}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${campaign.status === "ativa" ? "bg-success/15 text-success" : "bg-surface-strong text-ink-soft"}`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">
                    {campaign.startsAt ? campaign.startsAt.toLocaleDateString("pt-BR") : "—"}
                    {" → "}
                    {campaign.endsAt ? campaign.endsAt.toLocaleDateString("pt-BR") : "indeterminado"}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">
                    {targeting?.cities?.length ? `cidades: ${targeting.cities.join(", ")}` : "todas"} ·{" "}
                    {targeting?.devices?.length ? targeting.devices.join("/") : "todos os dispositivos"}
                  </td>
                </tr>
              );
            })}
            {campaigns.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-ink-faint">Nenhuma campanha ainda.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

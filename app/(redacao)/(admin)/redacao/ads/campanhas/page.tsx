import type { Metadata } from "next";
import { and, desc, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  adCampaigns,
  adCampaignSlots,
  adProducts,
  adSlots,
  advertisers,
} from "@/lib/db/schema/business";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput } from "@/components/admin/field";
import { cities } from "@/lib/config";
import type { CampaignStatus } from "@/lib/ads/admin";

export const metadata: Metadata = { title: "Biblioteca publicitária — Conexão Ads" };
export const dynamic = "force-dynamic";

/**
 * PRT 007 — BIBLIOTECA PUBLICITÁRIA (missão item 05).
 * TODAS as campanhas em todos os status (ativas, anteriores, arquivadas,
 * agendadas, encerradas, pausadas, restauradas), com busca por
 * anunciante/título/período/município/situação e autonomia total do
 * Super Admin (missão item 03): restaurar, pausar/ativar, arquivar,
 * encerrar, duplicar, editar datas (vigência original × janela de
 * exibição × registro × republicação) e prioridade/ordem — sem restrições
 * temporais. A expiração nunca apaga arquivos nem impede reativação.
 */
const ALL_STATUSES: CampaignStatus[] = [
  "ativa",
  "restaurada",
  "agendada",
  "pausada",
  "encerrada",
  "arquivada",
  "rascunho",
  "aguardando",
  "cancelada",
  "sem_criativo",
  "erro",
];

const STATUS_TONE: Record<CampaignStatus, string> = {
  ativa: "bg-success/15 text-success",
  restaurada: "bg-warning/15 text-warning",
  agendada: "bg-info/15 text-info",
  pausada: "bg-surface-strong text-ink-soft",
  encerrada: "bg-surface-strong text-ink-soft",
  arquivada: "bg-surface-strong text-ink-faint",
  rascunho: "bg-surface-strong text-ink-faint",
  aguardando: "bg-info/15 text-info",
  cancelada: "bg-danger/15 text-danger",
  sem_criativo: "bg-danger/15 text-danger",
  erro: "bg-danger/15 text-danger",
};

const STATUS_LABEL: Record<CampaignStatus, string> = {
  ativa: "Ativa",
  restaurada: "Restaurada",
  agendada: "Agendada",
  pausada: "Pausada",
  encerrada: "Encerrada",
  arquivada: "Arquivada",
  rascunho: "Rascunho",
  aguardando: "Aguardando",
  cancelada: "Cancelada",
  sem_criativo: "Sem criativo",
  erro: "Erro",
};

function formatDate(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export default async function CampanhasPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criado?: string; ok?: string; q?: string; status?: string; municipio?: string; de?: string; ate?: string }>;
}) {
  const { erro, criado, ok, q, status, municipio, de, ate } = await searchParams;
  const db = getDb();

  const conditions = [];
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      or(
        ilike(adCampaigns.name, like),
        sql`EXISTS (SELECT 1 FROM advertisers a WHERE a.id = ${adCampaigns.advertiserId} AND a.name ILIKE ${like})`
      )!
    );
  }
  if (status && ALL_STATUSES.includes(status as CampaignStatus)) {
    conditions.push(sql`${adCampaigns.status} = ${status}`);
  }
  if (municipio) {
    conditions.push(sql`(${adCampaigns.targeting}->'cities')::jsonb ? ${municipio}`);
  }
  const parseBound = (v?: string): Date | null => {
    if (!v) return null;
    const d = new Date(`${v}T00:00:00-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const deDate = parseBound(de);
  const ateDate = parseBound(ate);
  if (deDate) {
    conditions.push(
      sql`(COALESCE(${adCampaigns.displayEndsAt}, ${adCampaigns.endsAt}) IS NULL
            OR COALESCE(${adCampaigns.displayEndsAt}, ${adCampaigns.endsAt}) >= ${deDate.toISOString()})`
    );
  }
  if (ateDate) {
    conditions.push(
      sql`(COALESCE(${adCampaigns.displayStartsAt}, ${adCampaigns.startsAt}) IS NULL
            OR COALESCE(${adCampaigns.displayStartsAt}, ${adCampaigns.startsAt}) <= ${ateDate.toISOString()})`
    );
  }

  const [campaigns, advertisersRows, products, slots, slotLinks] = db
    ? await Promise.all([
        db.query.adCampaigns.findMany({
          where: conditions.length > 0 ? and(...conditions) : undefined,
          orderBy: [desc(adCampaigns.createdAt)],
        }),
        db.query.advertisers.findMany({ orderBy: [advertisers.name] }),
        db.query.adProducts.findMany({ orderBy: [adProducts.name] }),
        db.query.adSlots.findMany({ orderBy: [adSlots.code] }),
        db.query.adCampaignSlots.findMany(),
      ])
    : [[], [], [], [], []];

  const advertiserName = new Map(advertisersRows.map((a) => [a.id, a.name]));
  const slotCode = new Map(slots.map((s) => [s.id, s.code]));
  const codesByCampaign = new Map<string, string[]>();
  for (const link of slotLinks) {
    const code = slotCode.get(link.slotId);
    if (!code) continue;
    const list = codesByCampaign.get(link.campaignId) ?? [];
    list.push(code);
    codesByCampaign.set(link.campaignId, list);
  }

  const activeCount = campaigns.filter((c) => c.status === "ativa" || c.status === "restaurada" || c.status === "agendada").length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Biblioteca publicitária</h1>
        <span className="text-xs font-semibold text-ink-soft">
          {campaigns.length} campanha(s) · {activeCount} em veiculação/agendada
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        Todas as campanhas em todos os status. Vigência original e janela de exibição são
        campos separados; nada é apagado por expiração e qualquer campanha pode ser
        restaurada manualmente.
      </p>

      {erro && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {criado && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">Campanha criada — adicione os criativos em Criativos.</p>}
      {ok && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{ok}</p>}

      {/* BUSCA (missão item 05) */}
      <form method="get" action="/redacao/ads/campanhas" className="mt-5 grid gap-3 rounded-xl border border-line bg-background p-4 shadow-card md:grid-cols-6">
        <Field label="Título ou anunciante" htmlFor="ads-q" className="md:col-span-2">
          <TextInput id="ads-q" name="q" defaultValue={q ?? ""} placeholder="ex.: Macro, Prefeitura…" />
        </Field>
        <Field label="Situação" htmlFor="ads-status">
          <SelectInput id="ads-status" name="status" defaultValue={status ?? ""}>
            <option value="">Todas</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Município (slug)" htmlFor="ads-municipio">
          <TextInput id="ads-municipio" name="municipio" defaultValue={municipio ?? ""} placeholder="cotia" list="ads-busca-cidades" />
          <datalist id="ads-busca-cidades">
            {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </datalist>
        </Field>
        <Field label="De" htmlFor="ads-de">
          <TextInput id="ads-de" name="de" type="date" defaultValue={de ?? ""} />
        </Field>
        <Field label="Até" htmlFor="ads-ate">
          <TextInput id="ads-ate" name="ate" type="date" defaultValue={ate ?? ""} />
        </Field>
        <div className="flex items-end gap-2">
          <button type="submit" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">Buscar</button>
          <a href="/redacao/ads/campanhas" className="rounded-lg border border-line px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface">Limpar</a>
        </div>
      </form>

      {/* CRIAÇÃO — sem restrição temporal (missão item 03) */}
      <details className="mt-4 rounded-xl border border-line bg-background shadow-card">
        <summary className="cursor-pointer px-5 py-3 text-sm font-bold text-ink">+ Nova campanha (datas passadas permitidas)</summary>
        <form method="post" action="/api/v1/admin/ads/campanhas" className="space-y-4 px-5 pb-5">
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
            <Field label="Situação inicial" htmlFor="campaign-status">
              <SelectInput id="campaign-status" name="status" defaultValue="ativa">
                {["rascunho", "agendada", "ativa", "pausada", "restaurada", "encerrada", "arquivada"].map((s) => (
                  <option key={s} value={s}>{STATUS_LABEL[s as CampaignStatus]}</option>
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
            <Field label="Prioridade (ordem — maior vence)" htmlFor="campaign-priority" hint="padrão 5">
              <TextInput id="campaign-priority" name="priority" type="number" min={0} defaultValue={5} />
            </Field>
            <Field label="Vigência ORIGINAL — início" htmlFor="campaign-starts" hint="dado histórico; datas passadas permitidas">
              <TextInput id="campaign-starts" name="starts_at" type="datetime-local" />
            </Field>
            <Field label="Vigência ORIGINAL — término" htmlFor="campaign-ends">
              <TextInput id="campaign-ends" name="ends_at" type="datetime-local" />
            </Field>
            <Field label="Janela de EXIBIÇÃO — início" htmlFor="campaign-display-starts" hint="vazio = usa a vigência original">
              <TextInput id="campaign-display-starts" name="display_starts_at" type="datetime-local" />
            </Field>
            <Field label="Janela de EXIBIÇÃO — término" htmlFor="campaign-display-ends" hint="preenchido o início, término vazio = SEM prazo">
              <TextInput id="campaign-display-ends" name="display_ends_at" type="datetime-local" />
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
                    <span className="font-mono text-xs">
                      {slot.number != null ? `${String(slot.number).padStart(2, "0")} · ` : ""}
                      {slot.code}
                    </span>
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
      </details>

      {/* BIBLIOTECA */}
      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Campanha</th>
              <th className="px-4 py-3 font-bold">Situação</th>
              <th className="px-4 py-3 font-bold">Vigência original</th>
              <th className="px-4 py-3 font-bold">Janela de exibição</th>
              <th className="px-4 py-3 font-bold">Posições</th>
              <th className="px-4 py-3 font-bold">Pr.</th>
              <th className="px-4 py-3 font-bold">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {campaigns.map((campaign) => {
              const codes = (codesByCampaign.get(campaign.id) ?? []).sort();
              const adv = campaign.advertiserId ? (advertiserName.get(campaign.advertiserId) ?? campaign.advertiser ?? "—") : (campaign.advertiser ?? "—");
              const historical = campaign.status === "encerrada" || campaign.status === "arquivada";
              return (
                <tr key={campaign.id} className="align-top hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{campaign.name}</p>
                    <p className="text-xs text-ink-faint">
                      {adv}
                      {campaign.republishedAt ? ` · republicada em ${formatDate(campaign.republishedAt)}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_TONE[campaign.status as CampaignStatus] ?? "bg-surface-strong text-ink-soft"}`}>
                      {STATUS_LABEL[campaign.status as CampaignStatus] ?? campaign.status}
                    </span>
                    {historical && (
                      <p className="mt-1 text-[10px] font-semibold uppercase text-ink-faint">histórica</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">
                    {formatDate(campaign.startsAt)} → {formatDate(campaign.endsAt)}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">
                    {campaign.displayStartsAt
                      ? `${formatDate(campaign.displayStartsAt)} → ${campaign.displayEndsAt ? formatDate(campaign.displayEndsAt) : "sem prazo"}`
                      : "= vigência original"}
                  </td>
                  <td className="px-4 py-3 text-[10px] font-mono text-ink-soft">
                    {codes.length ? codes.join(", ") : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">{campaign.priority}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {/* RESTAURAR/REPUBLICAR — liberdade total (missão item 03) */}
                      {campaign.status !== "restaurada" && (
                        <form method="post" action={`/api/v1/admin/ads/campanhas/${campaign.id}`}>
                          <CsrfInput />
                          <input type="hidden" name="action" value="restaurar" />
                          <button type="submit" className="rounded-md bg-warning/15 px-2 py-1 text-[11px] font-bold text-warning hover:bg-warning/25">
                            Restaurar
                          </button>
                        </form>
                      )}
                      {/* PAUSAR / ATIVAR manual */}
                      <form method="post" action={`/api/v1/admin/ads/campanhas/${campaign.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value={campaign.status === "pausada" ? "ativar" : "pausar"} />
                        <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">
                          {campaign.status === "pausada" ? "Ativar" : "Pausar"}
                        </button>
                      </form>
                      {/* ARQUIVAR / ENCERRAR */}
                      {campaign.status !== "arquivada" && (
                        <form method="post" action={`/api/v1/admin/ads/campanhas/${campaign.id}`}>
                          <CsrfInput />
                          <input type="hidden" name="action" value="arquivar" />
                          <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-faint hover:bg-surface">
                            Arquivar
                          </button>
                        </form>
                      )}
                      {campaign.status !== "encerrada" && (
                        <form method="post" action={`/api/v1/admin/ads/campanhas/${campaign.id}`}>
                          <CsrfInput />
                          <input type="hidden" name="action" value="encerrar" />
                          <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-faint hover:bg-surface">
                            Encerrar
                          </button>
                        </form>
                      )}
                      {/* DUPLICAR */}
                      <form method="post" action="/api/v1/admin/ads/campanhas/duplicar">
                        <CsrfInput />
                        <input type="hidden" name="id" value={campaign.id} />
                        <button type="submit" className="rounded-md bg-info/15 px-2 py-1 text-[11px] font-bold text-info hover:bg-info/25">
                          Duplicar
                        </button>
                      </form>
                      {/* EDITAR DATAS/JANELA */}
                      <details className="inline-block">
                        <summary className="cursor-pointer rounded-md border border-line px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">
                          Editar
                        </summary>
                        <div className="mt-1 w-72 rounded-lg border border-line bg-surface p-3 shadow-card">
                          <form method="post" action={`/api/v1/admin/ads/campanhas/${campaign.id}`} className="space-y-2">
                            <CsrfInput />
                            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Situação</p>
                            <SelectInput id={`st-${campaign.id}`} name="status" defaultValue={campaign.status}>
                              {ALL_STATUSES.map((s) => (
                                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                              ))}
                            </SelectInput>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Vigência original (início/término)</p>
                            <div className="grid grid-cols-2 gap-2">
                              <TextInput id={`starts-${campaign.id}`} name="starts_at" type="datetime-local"
                                defaultValue={campaign.startsAt ? toLocalInput(campaign.startsAt) : ""} />
                              <TextInput id={`ends-${campaign.id}`} name="ends_at" type="datetime-local"
                                defaultValue={campaign.endsAt ? toLocalInput(campaign.endsAt) : ""} />
                            </div>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Janela de exibição (término vazio = sem prazo)</p>
                            <div className="grid grid-cols-2 gap-2">
                              <TextInput id={`dstart-${campaign.id}`} name="display_starts_at" type="datetime-local"
                                defaultValue={campaign.displayStartsAt ? toLocalInput(campaign.displayStartsAt) : ""} />
                              <TextInput id={`dend-${campaign.id}`} name="display_ends_at" type="datetime-local"
                                defaultValue={campaign.displayEndsAt ? toLocalInput(campaign.displayEndsAt) : ""} />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <TextInput id={`prio-${campaign.id}`} name="priority" type="number" min={0}
                                defaultValue={campaign.priority} />
                              <TextInput id={`weight-${campaign.id}`} name="weight" type="number" min={1}
                                defaultValue={campaign.weight} />
                            </div>
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="is_active" defaultChecked={campaign.isActive} className="size-3.5 accent-[#f97316]" />
                                Ativa (is_active)
                              </label>
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="is_active_off" className="size-3.5 accent-[#f97316]" />
                                Desativar
                              </label>
                            </div>
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="gallery_visible" defaultChecked={campaign.galleryVisible} className="size-3.5 accent-[#f97316]" />
                                Na galeria /campanhas
                              </label>
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="gallery_visible_off" className="size-3.5 accent-[#f97316]" />
                                Fora da galeria
                              </label>
                            </div>
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="is_pinned" defaultChecked={campaign.isPinned} className="size-3.5 accent-[#f97316]" />
                                Fixada na posição
                              </label>
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <input type="checkbox" name="is_pinned_off" className="size-3.5 accent-[#f97316]" />
                                Remover fixação
                              </label>
                            </div>
                            <button type="submit" className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                              Salvar
                            </button>
                          </form>
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              );
            })}
            {campaigns.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-ink-faint">Nenhuma campanha encontrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Converte Date para o valor esperado por <input type="datetime-local"> em horário local. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

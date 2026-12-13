import { and, desc, eq, gte, ilike, inArray, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  adCampaigns,
  adCampaignSlots,
  adCreatives,
  adEvents,
  adProducts,
  adSlots,
} from "@/lib/db/schema/business";
import { createClickToken } from "@/lib/ads/tracking";

/**
 * MOTOR DE VEICULAÇÃO (seções 5/15-18/43-45/67/69) — seleção server-side
 * de campanhas para cada posição, com segmentação (cidade, editoria,
 * dispositivo, período, dias/horário), exclusividade, rotação ponderada e
 * frequency cap. Venda direta primeiro; programática via AdProvider
 * (BLOQUEADO POR CREDENCIAL até configuração — seções 65/66).
 *
 * PRT 020 A2: `selectAdPoolForSlot` + `filterAdPoolRows` — conjunto
 * ordenado de criativos para o Banner Slide rotativo (mesmo motor,
 * mesmas regras de segmentação/exclusividade/frequência).
 */

export interface AdContext {
  slotCode: string;
  page: string;
  citySlug?: string | null;
  categorySlug?: string | null;
  device: "desktop" | "tablet" | "mobile";
  sessionKey?: string | null;
}

export interface AdTargeting {
  cities?: string[];
  categories?: string[];
  devices?: string[];
  pages?: string[];
  weekdays?: number[];
  hourStart?: string;
  hourEnd?: string;
}

export interface SelectedCreative {
  campaignId: string;
  campaignName: string;
  creativeId: string;
  creativeType: string;
  fileUrl: string | null;
  htmlSafe: string | null;
  alt: string | null;
  cta: string | null;
  urlTarget: string | null;
  whatsapp: string | null;
  clickToken: string;
  viewport: string;
  width: number | null;
  height: number | null;
  /** TRUE para card nativo (sempre identificado como publicidade). */
  native: boolean;
  /** Slug do produto comercial (seções 6/7) — patrocinio-* para oferecimento. */
  productSlug: string | null;
}

/** Linha candidata do pool — subconjunto do join campanhas×criativos (seção A2). */
export interface SlotCandidateRow {
  campaignId: string;
  campaignName: string;
  isExclusive: boolean;
  /** PRT 009 B.1 — campanha FIXADA na posição vence a rotação do slot. */
  isPinned: boolean;
  weight: number;
  frequencyCap: number | null;
  targeting: AdTargeting | null;
  urlTarget: string | null;
  whatsapp: string | null;
  creativeId: string;
  creativeType: string;
  fileUrl: string | null;
  htmlSafe: string | null;
  alt: string | null;
  cta: string | null;
  viewport: string;
  width: number | null;
  height: number | null;
  productSlug: string | null;
}

/** MATCH DE SEGMENTAÇÃO — função pura e testável (seção 84). */
export function matchesTargeting(
  targeting: AdTargeting | null,
  context: {
    citySlug?: string | null;
    categorySlug?: string | null;
    device: string;
    page: string;
    now?: Date;
  }
): boolean {
  if (!targeting) return true;
  const now = context.now ?? new Date();

  if (targeting.cities?.length) {
    if (!context.citySlug || !targeting.cities.includes(context.citySlug)) return false;
  }
  if (targeting.categories?.length) {
    if (!context.categorySlug || !targeting.categories.includes(context.categorySlug)) return false;
  }
  if (targeting.devices?.length && !targeting.devices.includes(context.device)) return false;
  if (targeting.pages?.length && !targeting.pages.includes(context.page)) return false;
  if (targeting.weekdays?.length && !targeting.weekdays.includes(now.getDay())) return false;
  if (targeting.hourStart || targeting.hourEnd) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    const start = toMinutes(targeting.hourStart);
    const end = toMinutes(targeting.hourEnd);
    if (start !== null && minutes < start) return false;
    if (end !== null && minutes > end) return false;
  }
  return true;
}

function toMinutes(value?: string): number | null {
  if (!value) return null;
  const [hours, minutes] = value.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * PRT 009 B.1 — FIXAÇÃO EM POSIÇÃO (função pura, testável):
 * se há campanha fixada (pinned) entre os candidatos do slot, o pool
 * restringe-se às campanhas fixadas — a rotação continua entre fixadas
 * quando houver mais de uma.
 */
export function applyPinRestriction(rows: SlotCandidateRow[]): SlotCandidateRow[] {
  const pinned = rows.filter((row) => row.isPinned);
  return pinned.length > 0 ? pinned : rows;
}

/**
 * PRT 007 — STATUS VEICULÁVEIS (autonomia do Super Admin).
 * O motor veicula automaticamente: ativa (normal), restaurada (republicada
 * após vigência original) e agendada (aparece sozinha quando a janela de
 * exibição começa — sem escrita automática de status).
 * pausada/arquivada/encerrada/cancelada/rascunho/… NUNCA são veiculadas,
 * mas o Super Admin pode reativá-las manualmente a qualquer momento —
 * nenhuma regra temporal impede (missão item 03).
 */
export const AUTO_DISPLAY_STATUSES = ["ativa", "restaurada", "agendada"] as const;

export type DisplayWindowInput = {
  startsAt: Date | null;
  endsAt: Date | null;
  displayStartsAt: Date | null;
  displayEndsAt: Date | null;
};

/**
 * PRT 007 — JANELA DE EXIBIÇÃO (função pura e testável, seção 84).
 * Regra: se displayStartsAt está preenchido, vale a janela de EXIBIÇÃO
 * [displayStartsAt, displayEndsAt] (displayEndsAt NULL = sem prazo).
 * Caso contrário, vale a vigência ORIGINAL [startsAt, endsAt]
 * (limite NULL = aberto). A expiração nunca apaga nem bloqueia
 * reativação — apenas tira a campanha da veiculação automática.
 */
export function isDisplayWindowOpen(
  input: DisplayWindowInput,
  now: Date = new Date()
): boolean {
  const hasDisplayWindow = input.displayStartsAt !== null;
  const start = hasDisplayWindow ? input.displayStartsAt : input.startsAt;
  const end = hasDisplayWindow ? input.displayEndsAt : input.endsAt;
  if (start && start.getTime() > now.getTime()) return false;
  if (end && end.getTime() < now.getTime()) return false;
  return true;
}

/**
 * FILTRO DO POOL (PRT 020 A2) — função pura e testável:
 * 1. viewport do criativo (desktop/tablet/mobile/all) compatível com o dispositivo;
 * 2. segmentação da campanha (matchesTargeting);
 * 3. exclusividade vence — pool restrito à campanha exclusiva (seção 43);
 * 4. limite de slides (padrão 6) preservando a ordem de prioridade do SQL.
 */
export function filterAdPoolRows(
  rows: SlotCandidateRow[],
  context: {
    citySlug?: string | null;
    categorySlug?: string | null;
    device: string;
    page: string;
    now?: Date;
  },
  options: { limit?: number } = {}
): SlotCandidateRow[] {
  const now = context.now ?? new Date();
  const matched = rows.filter((row) => {
    if (row.viewport !== "all" && row.viewport !== context.device) return false;
    return matchesTargeting(row.targeting, {
      citySlug: context.citySlug,
      categorySlug: context.categorySlug,
      device: context.device,
      page: context.page,
      now,
    });
  });
  if (matched.length === 0) return [];

  const exclusive = matched.find((row) => row.isExclusive);
  let pool = exclusive
    ? matched.filter((row) => row.campaignId === exclusive.campaignId)
    : matched;

  const limit = options.limit ?? 6;
  if (pool.length > limit) pool = pool.slice(0, limit);
  return pool;
}

/**
 * PRT 007 — janela de exibição: display_starts_at preenchido => vale a
 * janela de exibição (fim NULL = sem prazo); senão, vigência original.
 * Extraído (PRT 012 F14) para reuso no fallback institucional.
 */
export function activeWindowConditions(): SQL[] {
  const nowIso = new Date().toISOString();
  const effStart = sql`COALESCE(${adCampaigns.displayStartsAt}, ${adCampaigns.startsAt})`;
  const startOk = sql`(${effStart} IS NULL OR ${effStart} <= ${nowIso})`;
  const endOk = sql`CASE
    WHEN ${adCampaigns.displayStartsAt} IS NOT NULL
      THEN (${adCampaigns.displayEndsAt} IS NULL OR ${adCampaigns.displayEndsAt} >= ${nowIso})
    ELSE (${adCampaigns.endsAt} IS NULL OR ${adCampaigns.endsAt} >= ${nowIso})
  END`;
  return [startOk, endOk];
}

/** Consulta compartilhada de candidatos por posição (selectForSlot e pool). */
async function fetchSlotCandidates(
  slotId: string,
  options?: { sponsorship?: boolean }
): Promise<SlotCandidateRow[]> {
  const db = getDb();
  if (!db) return [];

  const nowIso = new Date().toISOString();
  const [startOk, endOk] = activeWindowConditions();

  const rows = await db
    .select({
      campaignId: adCampaigns.id,
      campaignName: adCampaigns.name,
      isExclusive: adCampaigns.isExclusive,
      isPinned: adCampaigns.isPinned,
      weight: adCampaigns.weight,
      frequencyCap: adCampaigns.frequencyCap,
      targeting: adCampaigns.targeting,
      urlTarget: adCampaigns.urlTarget,
      whatsapp: adCampaigns.whatsapp,
      creativeId: adCreatives.id,
      creativeType: adCreatives.type,
      fileUrl: adCreatives.fileUrl,
      htmlSafe: adCreatives.htmlSafe,
      alt: adCreatives.alt,
      cta: adCreatives.cta,
      viewport: adCreatives.viewport,
      width: adCreatives.width,
      height: adCreatives.height,
      productSlug: adProducts.slug,
    })
    .from(adCampaigns)
    .innerJoin(adCampaignSlots, sql`${adCampaignSlots.campaignId} = ${adCampaigns.id}`)
    .innerJoin(adCreatives, sql`${adCreatives.campaignId} = ${adCampaigns.id}`)
    .leftJoin(adProducts, sql`${adProducts.id} = ${adCampaigns.productId}`)
    .where(
      and(
        sql`${adCampaignSlots.slotId} = ${slotId}`,
        ...(options?.sponsorship
          ? [sql`${adProducts.slug} IN ('patrocinio-editoria', 'patrocinio-cidade')`]
          : []),
        // PRT 007 — status veiculáveis (ativa/restaurada/agendada); os demais
        // nunca são veiculados automaticamente (reativação é ato manual).
        inArray(adCampaigns.status, [...AUTO_DISPLAY_STATUSES]),
        eq(adCampaigns.isActive, true),
        eq(adCreatives.active, true),
        startOk,
        endOk
      )
    )
    .orderBy(desc(adCampaigns.priority), desc(adCampaigns.createdAt));

  const mapped = rows.map((row) => ({
    ...row,
    targeting: row.targeting as AdTargeting | null,
  }));

  // PRT 009 B.1 — FIXAÇÃO EM POSIÇÃO (campanha fixada vence a rotação).
  return applyPinRestriction(mapped);
}

function toSelectedCreative(row: SlotCandidateRow): SelectedCreative {
  return {
    campaignId: row.campaignId,
    campaignName: row.campaignName,
    creativeId: row.creativeId,
    creativeType: row.creativeType,
    fileUrl: row.fileUrl,
    htmlSafe: row.htmlSafe,
    alt: row.alt,
    cta: row.cta,
    urlTarget: row.urlTarget,
    whatsapp: row.whatsapp,
    clickToken: createClickToken(row.campaignId, row.creativeId),
    viewport: row.viewport,
    width: row.width ?? null,
    height: row.height ?? null,
    native: row.creativeType === "native",
    productSlug: row.productSlug ?? null,
  };
}

/**
 * FILTRO DE VIEWPORT PARA POSIÇÃO ÚNICA (PRT 024 FASE H.2) — o mesmo
 * critério do pool (filterAdPoolRows), para o selectAdForSlot:
 * criativos desktop/tablet/mobile só concorrem no dispositivo correspondente.
 * Função pura e testável (seção 84).
 */
export function matchesViewport(
  viewport: string,
  device: AdContext["device"]
): boolean {
  return viewport === "all" || viewport === device;
}

async function selectForSlot(
  context: AdContext,
  options?: { sponsorship?: boolean }
): Promise<SelectedCreative | null> {
  const db = getDb();
  if (!db) return null;

  const slot = await db.query.adSlots.findFirst({
    where: and(eq(adSlots.code, context.slotCode), eq(adSlots.active, true)),
  });
  if (!slot) return null;

  const now = new Date();
  const rows = await fetchSlotCandidates(slot.id, options);

  const candidates = rows.filter(
    (row) =>
      matchesViewport(row.viewport, context.device) &&
      matchesTargeting(row.targeting, {
        citySlug: context.citySlug,
        categorySlug: context.categorySlug,
        device: context.device,
        page: context.page,
        now,
      })
  );

  if (candidates.length === 0) return null;

  // Exclusividade vence (seção 43)
  const exclusive = candidates.find((row) => row.isExclusive);
  const pool = exclusive ? [exclusive] : candidates;

  // Frequency cap (seção 45): respeita limite por sessão
  let eligible = pool;
  if (context.sessionKey) {
    const capped = await Promise.all(
      pool.map(async (row) => {
        if (!row.frequencyCap) return row;
        const countResult = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(adEvents)
          .where(
            and(
              eq(adEvents.campaignId, row.campaignId),
              eq(adEvents.eventType, "impression"),
              sql`${adEvents.sessionKey} = ${context.sessionKey}`,
              gte(adEvents.createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000))
            )
          );
        const count = Number(countResult[0]?.n ?? 0);
        return count < row.frequencyCap ? row : null;
      })
    );
    eligible = capped.filter((row): row is NonNullable<typeof row> => row !== null);
  }
  if (eligible.length === 0) return null;

  // Rotação ponderada (seção 44) — distribuição equilibrada por peso
  const totalWeight = eligible.reduce((sum, row) => sum + row.weight, 0);
  let pointer = Math.floor(Math.random() * totalWeight);
  let chosen = eligible[0];
  for (const row of eligible) {
    pointer -= row.weight;
    if (pointer < 0) {
      chosen = row;
      break;
    }
  }

  return toSelectedCreative(chosen);
}

/** Seleciona o criativo para a posição — null quando vazio (colapsa). */
export async function selectAdForSlot(
  context: AdContext
): Promise<SelectedCreative | null> {
  return selectForSlot(context);
}

/**
 * FALLBACK INSTITUCIONAL (PRT 012 F14) — somente quando o slot está REALMENTE
 * vazio (nenhum candidato elegível). Nunca substitui campanha contratada:
 * o fallback só é consultado se o primário retornar null. Pool restrito a
 * campanhas institucionais ativas em janela (prefixo "Institucional").
 */
export async function selectAdWithFallback(
  context: AdContext,
  options: { institutionalFallback?: boolean } = {}
): Promise<SelectedCreative | null> {
  const primary = await selectForSlot(context);
  if (primary) return primary;
  if (!options.institutionalFallback) return null;
  const db = getDb();
  if (!db) return null;
  const [startOk, endOk] = activeWindowConditions();
  const rows = await db
    .select({
      campaignId: adCampaigns.id,
      campaignName: adCampaigns.name,
      weight: adCampaigns.weight,
      creativeId: adCreatives.id,
      creativeType: adCreatives.type,
      fileUrl: adCreatives.fileUrl,
      htmlSafe: adCreatives.htmlSafe,
      alt: adCreatives.alt,
      cta: adCreatives.cta,
      viewport: adCreatives.viewport,
      width: adCreatives.width,
      height: adCreatives.height,
      urlTarget: adCampaigns.urlTarget,
      whatsapp: adCampaigns.whatsapp,
    })
    .from(adCampaigns)
    .innerJoin(adCreatives, sql`${adCreatives.campaignId} = ${adCampaigns.id}`)
    .where(
      and(
        ilike(adCampaigns.name, "Institucional%"),
        eq(adCampaigns.isActive, true),
        inArray(adCampaigns.status, [...AUTO_DISPLAY_STATUSES]),
        eq(adCreatives.active, true),
        startOk,
        endOk
      )
    )
    .orderBy(desc(adCampaigns.priority), desc(adCampaigns.createdAt));

  const eligible = rows.filter((r) => matchesViewport(r.viewport, context.device ?? "desktop"));
  if (eligible.length === 0) return null;
  const totalWeight = eligible.reduce((sum, r) => sum + r.weight, 0);
  let pointer = Math.floor(Math.random() * totalWeight);
  let chosen = eligible[0];
  for (const row of eligible) {
    pointer -= row.weight;
    if (pointer < 0) {
      chosen = row;
      break;
    }
  }
  return toSelectedCreative(chosen as SlotCandidateRow);
}

/**
 * PATROCÍNIO (seções 13/14/62) — campanhas dos produtos
 * patrocinio-editoria / patrocinio-cidade para o selo "Oferecimento".
 */
export async function selectSponsorshipForSlot(
  context: AdContext
): Promise<SelectedCreative | null> {
  return selectForSlot(context, { sponsorship: true });
}

/**
 * POOL PARA O BANNER SLIDE (PRT 020 A2) — lista ordenada (prioridade,
 * depois criação) de criativos compatíveis com o contexto. Mesmas regras
 * do motor: segmentação, exclusividade (pool restrito à campanha
 * exclusiva), frequency cap por sessão e limite de slides. Sem campanha:
 * lista vazia → o componente colapsa (nunca área vazia).
 */
export async function selectAdPoolForSlot(
  context: AdContext,
  options: { limit?: number } = {}
): Promise<SelectedCreative[]> {
  const db = getDb();
  if (!db) return [];

  const slot = await db.query.adSlots.findFirst({
    where: and(eq(adSlots.code, context.slotCode), eq(adSlots.active, true)),
  });
  if (!slot) return [];

  const rows = await fetchSlotCandidates(slot.id);
  const now = new Date();
  let pool = filterAdPoolRows(
    rows,
    {
      citySlug: context.citySlug,
      categorySlug: context.categorySlug,
      device: context.device,
      page: context.page,
      now,
    },
    options
  );

  // Frequency cap (seção 45) — idêntico ao selectForSlot
  if (context.sessionKey && pool.length > 0) {
    const capped = await Promise.all(
      pool.map(async (row) => {
        if (!row.frequencyCap) return row;
        const countResult = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(adEvents)
          .where(
            and(
              eq(adEvents.campaignId, row.campaignId),
              eq(adEvents.eventType, "impression"),
              sql`${adEvents.sessionKey} = ${context.sessionKey}`,
              gte(adEvents.createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000))
            )
          );
        const count = Number(countResult[0]?.n ?? 0);
        return count < row.frequencyCap ? row : null;
      })
    );
    pool = capped.filter((row): row is NonNullable<typeof row> => row !== null);
  }

  return pool.map(toSelectedCreative);
}

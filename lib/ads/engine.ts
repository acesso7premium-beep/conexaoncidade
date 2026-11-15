import { and, desc, eq, gte, sql } from "drizzle-orm";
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
  /** TRUE para card nativo (sempre identificado como publicidade). */
  native: boolean;
  /** Slug do produto comercial (seções 6/7) — patrocinio-* para oferecimento. */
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
  // postgres.js rejeita Date cru em fragmento sql — enviar ISO string
  const nowIso = now.toISOString();
  const startOk = sql`(${adCampaigns.startsAt} IS NULL OR ${adCampaigns.startsAt} <= ${nowIso})`;
  const endOk = sql`(${adCampaigns.endsAt} IS NULL OR ${adCampaigns.endsAt} >= ${nowIso})`;

  const rows = await db
    .select({
      campaignId: adCampaigns.id,
      campaignName: adCampaigns.name,
      isExclusive: adCampaigns.isExclusive,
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
      productSlug: adProducts.slug,
    })
    .from(adCampaigns)
    .innerJoin(adCampaignSlots, sql`${adCampaignSlots.campaignId} = ${adCampaigns.id}`)
    .innerJoin(adCreatives, sql`${adCreatives.campaignId} = ${adCampaigns.id}`)
    .leftJoin(adProducts, sql`${adProducts.id} = ${adCampaigns.productId}`)
    .where(
      and(
        sql`${adCampaignSlots.slotId} = ${slot.id}`,
        ...(options?.sponsorship
          ? [sql`${adProducts.slug} IN ('patrocinio-editoria', 'patrocinio-cidade')`]
          : []),
        eq(adCampaigns.status, "ativa"),
        eq(adCampaigns.isActive, true),
        eq(adCreatives.active, true),
        startOk,
        endOk
      )
    )
    .orderBy(desc(adCampaigns.priority));

  const candidates = rows.filter((row) =>
    matchesTargeting(row.targeting as AdTargeting | null, {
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

  return {
    campaignId: chosen.campaignId,
    campaignName: chosen.campaignName,
    creativeId: chosen.creativeId,
    creativeType: chosen.creativeType,
    fileUrl: chosen.fileUrl,
    htmlSafe: chosen.htmlSafe,
    alt: chosen.alt,
    cta: chosen.cta,
    urlTarget: chosen.urlTarget,
    whatsapp: chosen.whatsapp,
    clickToken: createClickToken(chosen.campaignId, chosen.creativeId),
    viewport: chosen.viewport,
    native: chosen.creativeType === "native",
    productSlug: chosen.productSlug ?? null,
  };
}

/** Seleciona o criativo para a posição — null quando vazio (colapsa). */
export async function selectAdForSlot(
  context: AdContext
): Promise<SelectedCreative | null> {
  return selectForSlot(context);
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

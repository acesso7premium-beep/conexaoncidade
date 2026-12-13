import { and, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, adEvents, adQrCodes } from "@/lib/db/schema/business";
import { verifyClickToken } from "@/lib/ads/tracking";

/**
 * REGISTRO DE EVENTOS PUBLICITÁRIOS (seções 46/47) — anti-fraude:
 * bots/crawlers, preview administrativo e refresh abusivo NUNCA contam.
 */

const BOT_PATTERNS =
  /bot|crawler|spider|slurp|curl|wget|python-requests|headless|preview|monitor/i;

export function isLikelyBot(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return BOT_PATTERNS.test(userAgent);
}

/** Registra impressão apenas se não for bot (e respeita o dedup da sessão). */
export async function recordAdImpression(params: {
  campaignId: string;
  creativeId: string;
  slotCode: string;
  page: string;
  device: string | null;
  sessionKey: string | null;
  userAgent: string | null;
  /** AD205 — classe de tráfego; default nao_classificado (nunca presume humano). */
  trafficClass?: string | null;
}): Promise<boolean> {
  if (isLikelyBot(params.userAgent)) return false;
  const db = getDb();
  if (!db) return false;

  // Refresh repetitivo: 1 impressão por campanha/sessão a cada 10 minutos
  if (params.sessionKey) {
    const recent = await db.query.adEvents.findFirst({
      where: and(
        eq(adEvents.campaignId, params.campaignId),
        eq(adEvents.eventType, "impression"),
        eq(adEvents.sessionKey, params.sessionKey),
        gte(adEvents.createdAt, new Date(Date.now() - 10 * 60 * 1000))
      ),
    });
    if (recent) return false;
  }

  await db.insert(adEvents).values({
    eventType: "impression",
    campaignId: params.campaignId,
    creativeId: params.creativeId,
    slotCode: params.slotCode,
    page: params.page,
    device: params.device,
    sessionKey: params.sessionKey,
    trafficClass: params.trafficClass ?? "nao_classificado",
  });
  return true;
}

export interface ResolvedClick {
  campaignId: string;
  creativeId: string;
  urlTarget: string | null;
  whatsapp: string | null;
}

/** Resolve o token de clique e registra o evento. */
export async function resolveClick(
  token: string,
  context: { page?: string; sessionKey?: string | null; userAgent?: string | null }
): Promise<ResolvedClick | null> {
  const verified = verifyClickToken(token);
  if (!verified) return null;

  const db = getDb();
  if (!db) return null;

  const campaign = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, verified.campaignId),
  });
  if (!campaign) return null;

  if (!isLikelyBot(context.userAgent ?? null)) {
    await db.insert(adEvents).values({
      eventType: "click",
      campaignId: verified.campaignId,
      creativeId: verified.creativeId,
      page: context.page ?? null,
      sessionKey: context.sessionKey ?? null,
    });
  }

  return {
    campaignId: verified.campaignId,
    creativeId: verified.creativeId,
    urlTarget: campaign.urlTarget,
    whatsapp: campaign.whatsapp,
  };
}

/** Registra scan de QR Code pelo token exclusivo da campanha. */
export async function recordQrScan(token: string): Promise<{ urlTarget: string | null } | null> {
  const db = getDb();
  if (!db) return null;
  const qr = await db.query.adQrCodes.findFirst({ where: eq(adQrCodes.token, token) });
  if (!qr) return null;
  const campaign = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, qr.campaignId),
  });
  if (!campaign) return null;
  await db.insert(adEvents).values({
    eventType: "qr_scan",
    campaignId: qr.campaignId,
    sessionKey: null,
  });
  return { urlTarget: campaign.urlTarget };
}

/** URL de destino validada — nunca open redirect para esquema perigoso. */
export function safeRedirectTarget(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

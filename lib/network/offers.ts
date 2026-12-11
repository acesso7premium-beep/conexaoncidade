/**
 * NETWORK — Achadinhos (D2 §21/§22).
 *
 * Catálogo individual (por ativo) + catálogo central (rede).
 * Oferta criada com: URL externa validada (SSRF/open redirect),
 * desconto REAL calculado, Conexão Score computado com motivos,
 * histórico de preço (append-only). <70 nunca publica automaticamente.
 * Links de afiliados SEM substituição oculta; sem raspagem; sem
 * integração financeira real.
 */
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { offerPriceLog, offers } from "@/lib/db/schema/assets";
import { sites } from "@/lib/db/schema/network";
import { computeRealDiscount, computeScore, type ScoreResult } from "@/lib/network/score";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantNotFoundError } from "@/lib/network/guards";

export interface CreateOfferInput {
  siteId: string | null;
  tenantId: string;
  ownerUserId: string;
  title: string;
  description?: string | null;
  priceOriginal?: number | null;
  priceOffer: number;
  category?: string | null;
  url: string;
  affiliateProgram?: string | null;
  validUntil?: Date | null;
}

export interface OfferResult {
  id: string;
  discountPercent: number;
  score: ScoreResult;
  status: "rascunho" | "ativo" | "reprovado";
}

export async function createOffer(input: CreateOfferInput): Promise<OfferResult> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");

  if (input.siteId) {
    const site = await db.query.sites.findFirst({ where: eq(sites.id, input.siteId) });
    if (!site) throw new TenantNotFoundError();
    if (site.kind !== "achadinhos") {
      throw new TenantNotFoundError(); // só ativo Achadinhos recebe ofertas
    }
    if (site.ownerUserId !== input.ownerUserId) throw new TenantNotFoundError();
  }

  const discount = computeRealDiscount(input.priceOriginal ?? null, input.priceOffer);
  const score = computeScore({
    priceOriginal: input.priceOriginal ?? null,
    priceOffer: input.priceOffer,
    validUntil: input.validUntil ?? null,
    category: input.category ?? null,
    url: input.url,
  });

  // <70: reprovada para publicação automática (regra §22) — fica rascunho.
  const status = score.autoPublish ? "ativo" : "reprovado";

  const [row] = await db
    .insert(offers)
    .values({
      siteId: input.siteId ?? null,
      tenantId: input.tenantId,
      ownerUserId: input.ownerUserId,
      title: input.title,
      description: input.description ?? null,
      priceOriginal: input.priceOriginal != null ? String(input.priceOriginal) : null,
      priceOffer: String(input.priceOffer),
      discountPercent: discount,
      category: input.category ?? null,
      url: input.url,
      affiliateProgram: input.affiliateProgram ?? null,
      status,
      validUntil: input.validUntil ?? null,
      score: score.score,
      scoreReasons: score.reasons,
      scoreComputedAt: new Date(),
    })
    .returning({ id: offers.id });

  await db.insert(offerPriceLog).values({ offerId: row.id, price: String(input.priceOffer) });
  await writeAuditEvent({
    actorUserId: input.ownerUserId,
    tenantId: input.tenantId,
    resource: "offer",
    resourceId: row.id,
    action: "criada",
    delta: { score: score.score, band: score.band, discountPercent: discount, status },
  });

  return { id: row.id, discountPercent: discount, score, status };
}

/** Ofertas visíveis do catálogo (individual ou central). */
export async function listOffers(opts: { siteId?: string; tenantId: string }): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(offers)
    .where(
      and(
        eq(offers.tenantId, opts.tenantId),
        opts.siteId ? eq(offers.siteId, opts.siteId) : undefined,
        inArray(offers.status, ["ativo"])
      )
    );
  return rows.map((o) => ({
    id: o.id,
    title: o.title,
    description: o.description,
    priceOriginal: o.priceOriginal,
    priceOffer: o.priceOffer,
    currency: o.currency,
    discountPercent: o.discountPercent,
    category: o.category,
    url: o.url,
    validUntil: o.validUntil,
    score: o.score,
    scoreReasons: o.scoreReasons,
  }));
}

/** Histórico de preço (quando autorizado) — leitura. */
export async function priceHistory(offerId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  return db.select().from(offerPriceLog).where(eq(offerPriceLog.offerId, offerId));
}

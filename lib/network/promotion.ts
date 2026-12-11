/**
 * NETWORK — Conexão News Boost (C6 §20–§26).
 *
 * Promoção orgânica/cruzada de notícias e veículos parceiros com:
 * - encaminhamento SEMPRE ao endereço ORIGINAL do veículo;
 * - tracking transparente com antifraude (dedupe, clique inválido);
 * - URLs externas validadas (open redirect/SSRF bloqueados);
 * - separação estrita entre promoção editorial e patrocinada.
 */
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  newsPromotions,
  promotionEvents,
  type promotionEventKind,
  type promotionKind,
} from "@/lib/db/schema/journalistic";
import { validateExternalUrl, SsrfBlockedError } from "@/lib/network/ssrf-guard";
import { writeAuditEvent } from "@/lib/network/audit";

export interface CreatePromotionInput {
  kind: (typeof promotionKind.enumValues)[number];
  articleId?: string | null;
  publisherId?: string | null;
  tenantId?: string | null;
  weight?: number;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export async function createPromotion(input: CreatePromotionInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(newsPromotions)
    .values({
      kind: input.kind,
      articleId: input.articleId ?? null,
      publisherId: input.publisherId ?? null,
      tenantId: input.tenantId ?? null,
      weight: input.weight ?? 100,
      status: "programada",
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
    })
    .returning({ id: newsPromotions.id });
  await writeAuditEvent({
    resource: "news_promotion",
    resourceId: row.id,
    action: "criada",
    delta: { kind: input.kind, patrocinada: input.kind === "patrocinada" },
  });
  return { id: row.id };
}

/**
 * Token de clique (HMAC) — rastreio transparente e à prova de adulteração.
 * O token identifica a promoção; o clique sempre leva ao destino ORIGINAL.
 */
export function issueClickToken(promotionId: string, secret: string): string {
  const payload = `${promotionId}.${Date.now().toString(36)}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

export function verifyClickToken(token: string, secret: string): { promotionId: string } | null {
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  let payload: string;
  try {
    payload = Buffer.from(payloadB64, "base64url").toString();
  } catch {
    return null;
  }
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const promotionId = payload.split(".")[0];
  if (!promotionId) return null;
  return { promotionId };
}

/** Valida o destino de uma promoção (URL original do veículo). */
export function validatePromotionTarget(rawUrl: string): URL {
  try {
    return validateExternalUrl(rawUrl);
  } catch (err) {
    if (err instanceof SsrfBlockedError) throw err;
    throw new SsrfBlockedError("URL de destino inválida");
  }
}

export interface TrackEventInput {
  promotionId: string;
  kind: (typeof promotionEventKind.enumValues)[number];
  tenantId?: string | null;
  targetUrl?: string | null;
  dedupeKey?: string | null;
}

/**
 * Registra impressão/clique com antifraude:
 * - dedupe por chave (cliques repetidos contam uma vez);
 * - destino validado (open redirect/SSRF bloqueados → evento inválido).
 */
export async function trackPromotionEvent(input: TrackEventInput): Promise<{ valid: boolean; invalidReason?: string }> {
  const db = getDb();
  if (!db) return { valid: false, invalidReason: "banco indisponível" };

  if (input.kind === "click" && input.targetUrl) {
    try {
      validatePromotionTarget(input.targetUrl);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "destino inválido";
      await db.insert(promotionEvents).values({
        promotionId: input.promotionId,
        kind: input.kind,
        tenantId: input.tenantId ?? null,
        targetUrl: input.targetUrl,
        valid: false,
        invalidReason: reason,
        dedupeKey: input.dedupeKey ?? null,
      });
      return { valid: false, invalidReason: reason };
    }
  }

  if (input.dedupeKey) {
    const existing = await db.query.promotionEvents.findFirst({
      where: eq(promotionEvents.dedupeKey, input.dedupeKey),
    });
    if (existing) {
      return { valid: false, invalidReason: "duplicado" };
    }
  }

  try {
    await db.insert(promotionEvents).values({
      promotionId: input.promotionId,
      kind: input.kind,
      tenantId: input.tenantId ?? null,
      targetUrl: input.kind === "click" ? input.targetUrl ?? null : null,
      valid: true,
      dedupeKey: input.dedupeKey ?? null,
    });
    return { valid: true };
  } catch {
    // Violação de unique (corrida de concorrência) → evento duplicado rejeitado.
    return { valid: false, invalidReason: "duplicado (concorrência)" };
  }
}

/** Métricas de audiência por veículo/notícia/origem (sem fingerprinting). */
export async function promotionMetrics(
  promotionId: string
): Promise<{ impressions: number; clicks: number; invalidClicks: number; ctr: number }> {
  const db = getDb();
  if (!db) return { impressions: 0, clicks: 0, invalidClicks: 0, ctr: 0 };
  const rows = await db
    .select()
    .from(promotionEvents)
    .where(and(eq(promotionEvents.promotionId, promotionId), eq(promotionEvents.valid, true)));
  const invalid = await db
    .select()
    .from(promotionEvents)
    .where(and(eq(promotionEvents.promotionId, promotionId), eq(promotionEvents.valid, false)));
  const impressions = rows.filter((r) => r.kind === "impression").length;
  const clicks = rows.filter((r) => r.kind === "click").length;
  return {
    impressions,
    clicks,
    invalidClicks: invalid.length,
    ctr: impressions > 0 ? Math.round((clicks / impressions) * 1000) / 10 : 0,
  };
}

/** Gera chave de dedupe aleatória (uso interno de testes/widgets). */
export function randomDedupeKey(): string {
  return randomBytes(12).toString("hex");
}

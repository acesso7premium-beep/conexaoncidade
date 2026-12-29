import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adMetricEvents } from "@/lib/db/schema/comercial";
import {
  classifyMetricEvent,
  invalidInteraction,
  validDedupKey,
  type MetricKind,
} from "@/lib/comercial/janela2/metricas";

const KINDS: ReadonlySet<MetricKind> = new Set(["render_servido", "impressao_visivel", "clique"]);

/**
 * PRT 020 ADENDO 012 — FASE C: BEACON PÚBLICO DE EVENTOS.
 * POST /api/v1/ads/eventos — JSON {campaignId, pieceRef, slotNumber,
 * surface, device, citySlug, kind, dedupKey, isTest}. A FASE é calculada
 * NO SERVIDOR (timestamp real × janela aprovada); timestamp do cliente
 * NUNCA é aceito. Idempotente por dedupKey; falha de métrica NUNCA
 * bloqueia render/redirect (sempre 204). Rate limit em memória efêmera
 * (sem persistência de IP — LGPD). Sem PII.
 */

// Rate limit efêmero: hash de IP só na memória do processo, TTL 60s.
const windowMs = 60_000;
const maxEventsPerWindow = 60;
const recent = new Map<string, number[]>();

function rateOk(sourceIp: string | null): boolean {
  const key = createHash("sha256").update(sourceIp ?? "anon").digest("hex");
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= maxEventsPerWindow) return false;
  list.push(now);
  recent.set(key, list);
  if (recent.size > 2000) {
    for (const [k, v] of recent) {
      if (v.every((t) => now - t > windowMs)) recent.delete(k);
    }
  }
  return true;
}

export async function POST(request: Request) {
  const sourceIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  if (!rateOk(sourceIp)) {
    return new Response(null, { status: 204 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 204 });
  }

  const kind = String(body.kind ?? "");
  if (!KINDS.has(kind as MetricKind)) return new Response(null, { status: 204 });

  const campaignId = typeof body.campaignId === "string" && body.campaignId.length <= 64 ? body.campaignId : null;
  const pieceRef = typeof body.pieceRef === "string" && body.pieceRef.length <= 128 ? body.pieceRef : null;
  const slotNumber = Number.isInteger(body.slotNumber) ? (body.slotNumber as number) : null;
  const surface = typeof body.surface === "string" && body.surface.length <= 64 ? body.surface : null;
  const device = ["desktop", "tablet", "mobile"].includes(String(body.device)) ? String(body.device) : null;
  const citySlug = typeof body.citySlug === "string" && body.citySlug.length <= 64 ? body.citySlug : null;
  const rawDedup = typeof body.dedupKey === "string" ? body.dedupKey : null;
  const dedupKey = validDedupKey(rawDedup) ? rawDedup : null;
  const isTest = body.isTest === true || body.isTest === "true";
  const ua = request.headers.get("user-agent");
  const badInteraction = invalidInteraction(request.method, ua);

  const occurredAt = new Date(); // SEMPRE o servidor
  const db = getDb();
  const window = campaignId
    ? await db
        ?.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId), columns: { startsAt: true, endsAt: true, displayStartsAt: true } })
        .then((c) => (c ? { startsAt: c.startsAt, endsAt: c.endsAt, displayStartsAt: c.displayStartsAt } : null))
        .catch(() => null) ?? null
    : null;

  const classified = classifyMetricEvent(
    {
      kind: kind as MetricKind,
      campaignId,
      pieceRef,
      slotNumber,
      surface,
      device,
      citySlug,
      source: "portal",
      dedupKey,
      occurredAt,
      isTest,
      invalidInteraction: badInteraction,
    },
    window
  );

  try {
    await db?.insert(adMetricEvents).values({
      campaignId: campaignId ?? undefined,
      pieceRef,
      slotNumber: slotNumber ?? undefined,
      surface,
      device,
      citySlug,
      kind: classified.kind,
      phase: classified.phase,
      source: "portal",
      dedupKey: classified.dedupKey ?? undefined,
      excluded: classified.excluded,
      exclusionReason: classified.exclusionReason ?? undefined,
      occurredAt,
    }).onConflictDoNothing();
  } catch {
    // falha de métrica NUNCA bloqueia render/redirect
  }

  return new Response(null, { status: 204 });
}

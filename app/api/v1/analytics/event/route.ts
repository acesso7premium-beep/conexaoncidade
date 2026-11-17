import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema/business";

/**
 * POST /api/v1/analytics/event — registro de eventos do artigo (seção 60).
 * Sem PII: apenas event_type, article_id (uuid), session id anônimo do
 * cookie de visitante e payload limitado. Rate-limit simples em memória.
 */

const EVENT_ALLOWLIST = new Set([
  "article_view",
  "article_audio_play",
  "article_audio_complete",
  "article_share",
  "article_copy_link",
  "article_font_increase",
  "article_font_decrease",
  "article_contrast_on",
  "article_contrast_off",
  "article_reading_mode",
  "article_language_change",
  "related_article_click",
  // Web Stories (seções 2/8/12 — PRT 021.1: faltavam na allowlist e
  // cada visualização gerava 400; adicionados sem mudar o resto)
  "webstory_view",
  "webstory_complete",
  "webstory_click_article",
  // Navegação e interações (Fase 7 — prompt §22)
  "menu_open",
  "menu_close",
  "search_open",
  "search_query",
  "search_result_click",
  "near_me_click",
  "network_service_click",
  "member_area_click",
  "login_start",
  "login_success",
  "signup_start",
  "signup_success",
  "article_click",
  "event_click",
  "bottom_nav_click",
]);

const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 120; // eventos por IP por minuto (bem folgado)

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export async function POST(request: NextRequest) {
  // Rate limit por IP
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (entry && now < entry.resetAt && entry.count >= RATE_LIMIT) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  if (!entry || now >= entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    entry.count += 1;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const data = (body ?? {}) as Record<string, unknown>;
  const eventType = typeof data.event_type === "string" ? data.event_type : "";
  if (!EVENT_ALLOWLIST.has(eventType)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const payload = data.payload;
  if (payload !== undefined && payload !== null && typeof payload !== "object") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ ok: false }, { status: 503 });

  await db.insert(analyticsEvents).values({
    eventType,
    articleId: isUuid(data.article_id) ? data.article_id : null,
    sessionId: request.cookies.get("conexao_visitor")?.value ?? null,
    device:
      /mobile|android|iphone/i.test(request.headers.get("user-agent") ?? "")
        ? "mobile"
        : "desktop",
    payload: payload as Record<string, unknown> | undefined,
  });

  return NextResponse.json({ ok: true });
}

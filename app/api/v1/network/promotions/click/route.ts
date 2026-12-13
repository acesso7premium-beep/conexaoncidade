/**
 * API NETWORK — clique de promoção News Boost (C6 §22 REGRA OBRIGATÓRIA).
 *
 * O leitor é SEMPRE direcionado ao endereço ORIGINAL do veículo parceiro.
 * Token HMAC válido + destino validado (open redirect/SSRF bloqueados)
 * + evento rastreado com antifraude. Sem redirecionamentos ocultos.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { newsPromotions } from "@/lib/db/schema/journalistic";
import { verifyClickToken, validatePromotionTarget, trackPromotionEvent } from "@/lib/network/promotion";

const CLICK_TOKEN_SECRET =
  process.env.NEWS_BOOST_CLICK_SECRET ?? "dev-news-boost-secret-local";

export async function GET(req: NextRequest) {
  const db = getDb();
  const token = req.nextUrl.searchParams.get("t");
  const destino = req.nextUrl.searchParams.get("u");
  if (!token || !destino) {
    return NextResponse.redirect(new URL("/", req.url), 302);
  }
  const payload = verifyClickToken(token, CLICK_TOKEN_SECRET);
  if (!payload) {
    return NextResponse.redirect(new URL("/", req.url), 302);
  }
  const promo = db
    ? await db.query.newsPromotions.findFirst({ where: eq(newsPromotions.id, payload.promotionId) })
    : null;
  if (!promo || promo.status !== "ativa") {
    return NextResponse.redirect(new URL("/", req.url), 302);
  }
  try {
    const url = validatePromotionTarget(destino);
    await trackPromotionEvent({
      promotionId: promo.id,
      kind: "click",
      targetUrl: url.toString(),
      dedupeKey: token,
    });
    // REGRA §22: 302 transparente ao endereço ORIGINAL do veículo.
    return NextResponse.redirect(url, 302);
  } catch {
    // Destino inválido: nunca redireciona (open redirect/SSRF bloqueados).
    return NextResponse.redirect(new URL("/", req.url), 302);
  }
}

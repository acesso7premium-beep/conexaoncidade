/**
 * API NETWORK — Achadinhos (D2): catálogo e criação com Conexão Score.
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { sites, tenantUsers } from "@/lib/db/schema/network";
import { createOffer, listOffers } from "@/lib/network/offers";
import { apiError } from "@/lib/api/response";

export async function GET(req: NextRequest) {
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const tenantId = req.nextUrl.searchParams.get("tenantId");
  const siteId = req.nextUrl.searchParams.get("siteId") ?? undefined;
  if (!tenantId) return apiError("invalid_request", "tenantId obrigatório.", 400);
  const ofertas = await listOffers({ tenantId, siteId });
  return NextResponse.json({ offers: ofertas });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para cadastrar ofertas.", 401);
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);

  let body: {
    siteId?: string | null;
    tenantId?: string;
    title?: string;
    description?: string;
    priceOriginal?: number | null;
    priceOffer?: number;
    category?: string;
    url?: string;
    affiliateProgram?: string;
    validUntil?: string;
  };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  if (!body.tenantId || !body.title || !body.url || body.priceOffer === undefined) {
    return apiError("invalid_request", "tenantId, title, url e priceOffer obrigatórios.", 400);
  }

  if (body.siteId) {
    const site = await db.query.sites.findFirst({
      where: and(eq(sites.id, body.siteId), eq(sites.ownerUserId, session.userId)),
    });
    if (!site) return apiError("not_found", "Ativo não encontrado.", 404);
  } else {
    const membership = await db.query.tenantUsers.findFirst({
      where: and(eq(tenantUsers.userId, session.userId), eq(tenantUsers.tenantId, body.tenantId)),
    });
    if (!membership) return apiError("forbidden", "Sem vínculo com este tenant.", 403);
  }

  const result = await createOffer({
    siteId: body.siteId ?? null,
    tenantId: body.tenantId,
    ownerUserId: session.userId,
    title: body.title,
    description: body.description ?? null,
    priceOriginal: body.priceOriginal ?? null,
    priceOffer: body.priceOffer,
    category: body.category ?? null,
    url: body.url,
    affiliateProgram: body.affiliateProgram ?? null,
    validUntil: body.validUntil ? new Date(body.validUntil) : null,
  });
  return NextResponse.json(
    {
      offer: {
        id: result.id,
        status: result.status,
        discountPercent: result.discountPercent,
        score: result.score.score,
        band: result.score.band,
        reasons: result.score.reasons,
      },
    },
    { status: 201 }
  );
}

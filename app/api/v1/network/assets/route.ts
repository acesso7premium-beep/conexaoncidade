/**
 * API NETWORK — ativos digitais do participante (D1 §07).
 * GET lista os ativos do usuário autenticado (SOMENTE os próprios).
 * POST provisiona os 4 ativos (idempotente).
 */
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { tenantUsers } from "@/lib/db/schema/network";
import { and, eq } from "drizzle-orm";
import { listUserAssets, provisionFourAssets } from "@/lib/network/provisioning";
import { apiError } from "@/lib/api/response";

export async function GET() {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para ver seus ativos.", 401);
  const assets = await listUserAssets(session.userId);
  return NextResponse.json({ assets });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para provisionar seus ativos.", 401);
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  let body: { tenantId?: string };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  if (!body.tenantId) return apiError("invalid_request", "tenantId obrigatório.", 400);
  // Membership validada no backend (nunca confiar no corpo):
  const membership = await db.query.tenantUsers.findFirst({
    where: and(eq(tenantUsers.userId, session.userId), eq(tenantUsers.tenantId, body.tenantId)),
  });
  if (!membership || membership.roleKey !== "participante") {
    return apiError("forbidden", "Apenas participantes recebem os 4 ativos.", 403);
  }
  const result = await provisionFourAssets(session.userId, body.tenantId);
  return NextResponse.json({ provisioned: result }, { status: 201 });
}

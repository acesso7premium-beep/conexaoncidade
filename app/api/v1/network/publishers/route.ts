/**
 * API NETWORK — veículos e portais (C1 iPortal.news).
 * GET lista habilitados/ativos · POST cadastra (parceiro/independente).
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishers } from "@/lib/db/schema/network";
import { apiError } from "@/lib/api/response";
import { guardAdminApi } from "@/lib/auth/route-guard";

export async function GET(req: NextRequest) {
  const db = getDb();
  if (!db) return NextResponse.json({ publishers: [], total: 0 });
  const status = req.nextUrl.searchParams.get("status");
  const rows = status
    ? await db.select().from(publishers).where(eq(publishers.status, status as never))
    : await db
        .select()
        .from(publishers)
        .where(inArray(publishers.status, ["ativo", "habilitado"]));
  // Visão pública: sem configurações internas de parceiros.
  return NextResponse.json({
    publishers: rows.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      kind: p.kind,
      externalDomain: p.externalDomain,
      status: p.status,
      logoUrl: p.logoUrl,
      editorias: p.editorias,
    })),
    total: rows.length,
  });
}

export async function POST(req: NextRequest) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  let body: { name?: string; slug?: string; kind?: string; externalDomain?: string };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  if (!body.name || !body.slug) {
    return apiError("invalid_request", "name e slug são obrigatórios.", 400);
  }
  const kind = (["proprio", "franqueado", "parceiro", "hospedado", "migrado", "miniportal", "especializado"] as const).includes(
    body.kind as never
  )
    ? body.kind
    : "parceiro";
  try {
    const [row] = await db
      .insert(publishers)
      .values({
        name: body.name,
        slug: body.slug,
        kind: kind as never,
        externalDomain: body.externalDomain ?? null,
        status: "rascunho", // cadastro NÃO exige transferência de domínio/hospedagem
      })
      .returning({ id: publishers.id, slug: publishers.slug });
    return NextResponse.json({ publisher: row }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message.includes("unique")) {
      return apiError("conflict", "Slug já cadastrado.", 409);
    }
    throw err;
  }
}

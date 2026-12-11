/**
 * API NETWORK — releases (C4/C5).
 * POST cria release institucional (rascunho; embargo opcional).
 * GET lista releases visíveis (embargo respeitado).
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { pressReleases } from "@/lib/db/schema/journalistic";
import { createRelease, listVisibleReleases } from "@/lib/network/release-service";
import { apiError } from "@/lib/api/response";
import { guardAdminApi } from "@/lib/auth/route-guard";

export async function GET() {
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const releases = await listVisibleReleases(100);
  return NextResponse.json({ releases });
}

export async function POST(req: NextRequest) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  let body: {
    institutionId?: string;
    departmentId?: string;
    authorUserId?: string;
    territoryId?: string;
    title?: string;
    subtitle?: string;
    body?: string;
    categories?: string[];
    tags?: string[];
    credits?: string;
    rights?: string;
    contacts?: Record<string, string>;
    embargoUntil?: string;
    scheduledAt?: string;
  };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  if (!body.institutionId || !body.title || !body.body) {
    return apiError("invalid_request", "institutionId, title e body são obrigatórios.", 400);
  }
  const { id } = await createRelease({
    institutionId: body.institutionId,
    departmentId: body.departmentId ?? null,
    authorUserId: body.authorUserId ?? null,
    territoryId: body.territoryId ?? null,
    title: body.title,
    subtitle: body.subtitle ?? null,
    body: body.body,
    categories: body.categories ?? [],
    tags: body.tags ?? [],
    credits: body.credits ?? null,
    rights: body.rights ?? null,
    contacts: body.contacts ?? undefined,
    embargoUntil: body.embargoUntil ? new Date(body.embargoUntil) : null,
    scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
  });
  const release = await db.query.pressReleases.findFirst({ where: eq(pressReleases.id, id) });
  return NextResponse.json({ release }, { status: 201 });
}

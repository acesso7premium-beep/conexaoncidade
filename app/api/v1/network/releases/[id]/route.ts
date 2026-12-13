/**
 * API NETWORK — ações por release (C4/C5): detalhe, aprovação,
 * correção (nova versão), revogação, distribuição, cancelamento.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { pressReleases } from "@/lib/db/schema/journalistic";
import { releaseVersions } from "@/lib/db/schema/journalistic";
import {
  addReleaseVersion,
  approveRelease,
  revokeRelease,
} from "@/lib/network/release-service";
import { distributeRelease, cancelFutureDeliveries, type EligibleRecipient } from "@/lib/network/distribution";
import { apiError } from "@/lib/api/response";
import { guardAdminApi } from "@/lib/auth/route-guard";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.id, id),
  });
  if (!release) return apiError("not_found", "Release não encontrado.", 404);
  const versoes = await db
    .select()
    .from(releaseVersions)
    .where(eq(releaseVersions.releaseId, id));
  return NextResponse.json({
    release: {
      id: release.id,
      institutionId: release.institutionId,
      departmentId: release.departmentId,
      territoryId: release.territoryId,
      title: release.title,
      subtitle: release.subtitle,
      bodyOriginal: release.bodyOriginal,
      status: release.status,
      embargoUntil: release.embargoUntil,
      categories: release.categories,
      tags: release.tags,
      currentVersion: release.currentVersion,
      distributedAt: release.distributedAt,
    },
    versions: versoes.map((v) => ({
      version: v.version,
      title: v.title,
      body: v.body,
      changeNote: v.changeNote,
      createdAt: v.createdAt,
    })),
  });
}

/** Ações: {action: "aprovar"|"revogar"|"corrigir"|"distribuir"|"cancelar_envios", ...} */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  const { id } = await ctx.params;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  let body: {
    action?: string;
    approverUserId?: string;
    authorUserId?: string;
    title?: string;
    body?: string;
    changeNote?: string;
    recipients?: EligibleRecipient[];
  };
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }

  switch (body.action) {
    case "aprovar": {
      if (!body.approverUserId) return apiError("invalid_request", "approverUserId obrigatório.", 400);
      const { status } = await approveRelease(id, body.approverUserId);
      return NextResponse.json({ status });
    }
    case "revogar": {
      await revokeRelease(id);
      return NextResponse.json({ status: "revogado" });
    }
    case "corrigir": {
      if (!body.title || !body.body) return apiError("invalid_request", "title e body obrigatórios.", 400);
      const { version } = await addReleaseVersion(id, {
        title: body.title,
        body: body.body,
        changeNote: body.changeNote ?? null,
        authorUserId: body.authorUserId ?? null,
      });
      return NextResponse.json({ version });
    }
    case "distribuir": {
      if (!Array.isArray(body.recipients)) return apiError("invalid_request", "recipients obrigatório.", 400);
      const result = await distributeRelease(id, body.recipients);
      if (result.blocked) {
        return apiError("blocked", result.reason ?? "distribuição bloqueada", 409);
      }
      return NextResponse.json(result);
    }
    case "cancelar_envios": {
      const count = await cancelFutureDeliveries(id);
      return NextResponse.json({ cancelados: count });
    }
    default:
      return apiError("invalid_request", "Ação desconhecida.", 400);
  }
}

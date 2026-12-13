/**
 * API NETWORK — caixa de entrada do jornalista (C5 §18).
 * GET /api/v1/network/journalist/inbox?journalistId=…
 * Retorna releases DISTRIBUÍDOS para o jornalista (embargo respeitado),
 * com ações possíveis. Nunca expõe rascunhos editoriais de terceiros.
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { pressReleases, releaseRecipients } from "@/lib/db/schema/journalistic";
import { isEmbargoed } from "@/lib/network/release-service";
import { apiError } from "@/lib/api/response";

export async function GET(req: NextRequest) {
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const journalistId = req.nextUrl.searchParams.get("journalistId");
  if (!journalistId) return apiError("invalid_request", "journalistId obrigatório.", 400);

  const entregas = await db
    .select({
      releaseId: releaseRecipients.releaseId,
      status: releaseRecipients.status,
      channel: releaseRecipients.channel,
      createdAt: releaseRecipients.createdAt,
    })
    .from(releaseRecipients)
    .where(
      and(
        eq(releaseRecipients.recipientKind, "jornalista"),
        eq(releaseRecipients.recipientId, journalistId)
      )
    );

  const releases = await Promise.all(
    entregas.map(async (e) => {
      const release = await db.query.pressReleases.findFirst({
        where: eq(pressReleases.id, e.releaseId),
      });
      if (!release) return null;
      if (release.status === "revogado") return null; // revogado some da caixa
      if (isEmbargoed(release)) return null; // embargo obrigatório
      return {
        id: release.id,
        title: release.title,
        subtitle: release.subtitle,
        institutionId: release.institutionId,
        departmentId: release.departmentId,
        categories: release.categories,
        tags: release.tags,
        distributedAt: release.distributedAt,
        delivery: { status: e.status, channel: e.channel },
      };
    })
  );

  return NextResponse.json({
    inbox: releases.filter((r): r is NonNullable<typeof r> => r !== null),
    total: entregas.length,
  });
}

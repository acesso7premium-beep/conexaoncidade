import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { videos } from "@/lib/db/schema/media";
import { apiError, ok } from "@/lib/api/response";

/** GET /api/v1/videos — Conexão TV (seção 12). ?tipo= */
export async function GET(request: Request) {
  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados não configurado neste ambiente.", 503);
  }

  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo");

  const rows = await db.query.videos.findMany({
    where: tipo ? and(eq(videos.type, tipo as never)) : undefined,
    orderBy: [desc(videos.publishedAt), desc(videos.createdAt)],
    limit: 50,
  });

  return ok({
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      videoUrl: row.videoUrl,
      embedUrl: row.embedUrl,
      provider: row.provider,
      type: row.type,
      thumbnailUrl: row.thumbnailUrl,
      durationSec: row.durationSec,
      isLive: row.isLive,
      publishedAt: row.publishedAt?.toISOString(),
    })),
  });
}

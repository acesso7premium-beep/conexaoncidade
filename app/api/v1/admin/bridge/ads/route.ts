import { NextResponse, type NextRequest } from "next/server";
import { authAdminActor } from "@/lib/admin-bridge/route-helpers";
import { adsOverview } from "@/lib/services/ads-import";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/bridge/ads — visão geral REAL da publicidade
 * (contagens por tabela existente + últimas campanhas). Somente leitura;
 * a gestão completa continua nas telas nativas da Redação.
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const overview = await adsOverview();
  if (!overview) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, ...overview });
}

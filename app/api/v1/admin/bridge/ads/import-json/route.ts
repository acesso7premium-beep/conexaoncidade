import { NextResponse, type NextRequest } from "next/server";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import {
  ADS_IMPORT_MAX_BYTES,
  importAdsJson,
  validateAdsImportShape,
} from "@/lib/services/ads-import";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/bridge/ads/import-json — importação em lote de
 * publicidade pelo contrato 06-FASE-E-03 (PRT 024 FASE E — E2).
 *
 * - Ator assinado + canManageTaxonomy (editor+) — paridade com as rotas
 *   nativas de publicidade.
 * - Idempotente por chave natural; nunca apaga/sobrescreve.
 * - Resposta honesta: { ok, importados, ignorados, erros }.
 */
export async function POST(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!canManageTaxonomy(auth.ctx.actorRole)) return forbidden();

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > ADS_IMPORT_MAX_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Documento acima do limite de 2 MB." },
      { status: 413 }
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const shape = validateAdsImportShape(payload);
  if (!shape.ok) {
    return NextResponse.json({ ok: false, error: shape.error }, { status: 400 });
  }

  const result = await importAdsJson(
    { actorId: auth.ctx.actorId, actorRole: auth.ctx.actorRole },
    payload
  );
  return NextResponse.json(result, { status: 200 });
}

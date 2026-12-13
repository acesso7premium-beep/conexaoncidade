import { NextResponse, type NextRequest } from "next/server";
import { can } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { processEditorialInput } from "@/lib/noticias-ai/pipeline";
import { detectInput } from "@/lib/noticias-ai/detect";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/bridge/noticias-ai — processa entrada colada
 * (texto/URL/lote/JSON — detecção automática, seção 17) pela ponte.
 * Reutiliza INTEGRALMENTE processEditorialInput (nenhum processador novo).
 * Nunca publica sozinho: resultado vai para a fila editorial ou é
 * autoaprovado somente com fonte autoaprovada + auditoria perfeita.
 *
 * Form-data (mesmos campos da rota nativa):
 *   entrada, source_id?, autoapprove? ("on")
 *
 * Resposta JSON (a UI do Conexão ID consome JSON; a rota nativa mantém
 * o redirect de formulário):
 *   { ok, status, queueItemId?, articleId?, jobId?, errors? }
 */
export async function POST(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!can(auth.ctx.actorRole, "criar")) return forbidden();

  const form = await request.formData();
  const input = String(form.get("entrada") ?? "");
  const sourceId = String(form.get("source_id") ?? "") || null;
  const autoApprove = form.get("autoapprove") === "on";

  if (!input.trim()) {
    return NextResponse.json(
      { ok: false, status: "erro", errors: [{ field: "_", message: "Informe o texto, URL(s) ou JSON." }] },
      { status: 400 }
    );
  }

  const detection = detectInput(input);
  const result = await processEditorialInput({
    input,
    actorId: auth.ctx.actorId,
    sourceId,
    autoApprove,
  });

  const payload: Record<string, unknown> = {
    ok: result.status !== "erro",
    status: result.status ?? "erro",
    detectedType: detection.type,
    queueItemId: result.queueItemId ?? null,
    articleId: result.articleId ?? null,
    audit: result.audit ?? null,
    errors: result.errors ?? null,
  };

  return NextResponse.json(payload, { status: result.status === "erro" ? 400 : 200 });
}

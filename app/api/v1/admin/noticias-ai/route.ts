import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { processEditorialInput } from "@/lib/noticias-ai/pipeline";
import { detectInput } from "@/lib/noticias-ai/detect";

/**
 * POST /api/v1/admin/noticias-ai — processa a entrada colada
 * (texto, URL, URLs ou JSON — detecção automática, seção 17).
 * Nunca publica sozinho: o resultado vai para a Fila Editorial
 * (ou é autoaprovado somente com fonte autoaprovada + auditoria perfeita).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const input = String(form.get("entrada") ?? "");
  const sourceId = String(form.get("source_id") ?? "") || null;
  const autoApprove = form.get("autoapprove") === "on";

  const detection = detectInput(input);
  const result = await processEditorialInput({
    input,
    actorId: session.userId,
    sourceId,
    autoApprove,
  });

  if (detection.type === "lote") {
    return adminRedirect(
      `/redacao/noticias-ai?ok=${encodeURIComponent("Lote processado — veja os resultados abaixo.")}`
    );
  }
  if (result.queueItemId) {
    return adminRedirect(`/redacao/fila/${result.queueItemId}`);
  }
  if (result.articleId) {
    return adminRedirect(`/redacao/noticias/${result.articleId}?criado=1`);
  }
  return adminRedirect(
    `/redacao/noticias-ai?erro=${encodeURIComponent(
      (result.errors ?? [{ message: "Falha no processamento." }]).map((e) => e.message).join(" ")
    )}`
  );
}

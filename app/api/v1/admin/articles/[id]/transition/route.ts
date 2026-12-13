import { revalidatePath } from "next/cache";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { transitionArticle } from "@/lib/services/article-service";

/**
 * POST /api/v1/admin/articles/{id}/transition — workflow editorial
 * (enviar_revisao, aprovar, agendar, publicar, atualizar, arquivar,
 * desarquivar). Permissões em lib/auth/permissions.ts.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const { id } = await params;
  const action = String(form.get("acao") ?? "");
  const allowed = [
    "enviar_revisao",
    "aprovar",
    "agendar",
    "publicar",
    "atualizar",
    "arquivar",
    "desarquivar",
  ];
  if (!allowed.includes(action)) {
    return apiError("invalid_action", "Ação de workflow inválida.", 400);
  }

  const result = await transitionArticle(
    { actorId: session.userId, actorRole: session.role },
    id,
    action as "enviar_revisao",
    {
      scheduledAt: String(form.get("scheduled_at") ?? "") || null,
      updateNote: String(form.get("update_note") ?? "") || null,
    }
  );

  if (result.error) {
    return adminRedirect(
`/redacao/noticias/${id}?erro=` + encodeURIComponent(result.error));
  }
  // HOME-02: publicacao revalida a Home imediatamente (ISR 300s preservado)
  if (action === "publicar" || action === "atualizar") {
    revalidatePath("/");
  }
  return adminRedirect(
`/redacao/noticias/${id}?ok=` + encodeURIComponent("Ação executada com sucesso."));
}

import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { checkAllSources } from "@/lib/radar/check";

/**
 * POST /api/v1/admin/radar/check — executa a verificação de todas as
 * fontes ativas agora (equivalente ao cron `npm run radar:run`).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi("editor", "editor_chefe", "administrador");
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const result = await checkAllSources();
  const withError = result.results.filter((r) => r.error);
  const newItems = result.results.reduce((sum, r) => sum + r.newItems, 0);

  const message = withError.length > 0
    ? `${result.checked} fontes verificadas · ${newItems} novas detecções · ${withError.length} com erro`
    : `${result.checked} fontes verificadas · ${newItems} novas detecções`;

  return adminRedirect(request, `/redacao/radar?ok=${encodeURIComponent(message)}`);
}

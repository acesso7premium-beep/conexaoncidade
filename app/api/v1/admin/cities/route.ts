import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { createCity } from "@/lib/services/taxonomy-service";

/** POST /api/v1/admin/cities — cria cidade de cobertura (editor+). */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const result = await createCity(
    { actorId: session.userId, actorRole: session.role },
    {
      name: String(form.get("name") ?? ""),
      slug: String(form.get("slug") ?? "") || undefined,
      state: String(form.get("state") ?? "") || undefined,
    }
  );

  if (result.errors) {
    return adminRedirect(
      request,
      "/redacao/cidades?erro=" + encodeURIComponent(result.errors.map((e) => e.message).join(" "))
    );
  }
  return adminRedirect(request, "/redacao/cidades?criado=1");
}

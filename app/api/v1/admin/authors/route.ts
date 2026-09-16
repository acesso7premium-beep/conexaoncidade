import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { createAuthor } from "@/lib/services/taxonomy-service";

/** POST /api/v1/admin/authors — cria autor (editor+). */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido. Recarregue a página.", 403);
  }

  const result = await createAuthor(
    { actorId: session.userId, actorRole: session.role },
    {
      name: String(form.get("name") ?? ""),
      slug: String(form.get("slug") ?? "") || undefined,
      bio: String(form.get("bio") ?? "") || undefined,
      email: String(form.get("email") ?? "") || undefined,
    }
  );

  if (result.errors) {
    return adminRedirect(request, "/redacao/authors?erro=" + encodeURIComponent(result.errors.map((e) => e.message).join(" ")));
  }
  return adminRedirect(request, "/redacao/authors?criado=1");
}

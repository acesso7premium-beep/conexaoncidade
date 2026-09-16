import { SESSION_COOKIE } from "@/lib/auth/session";
import { verifyCsrf } from "@/lib/auth/csrf";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";

/** POST /api/v1/admin/auth/logout — encerra a sessão. */
export async function POST(request: Request) {
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  return adminRedirect(request, "/redacao/login", (response) => {
    response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  });
}

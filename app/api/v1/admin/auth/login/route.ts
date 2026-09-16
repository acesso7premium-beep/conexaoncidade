import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema/community";
import { verifyPassword } from "@/lib/auth/crypto";
import { encodeSession, sessionTtlSeconds, SESSION_COOKIE } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/auth/csrf";
import { STAFF_ROLES } from "@/lib/auth/permissions";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";

/**
 * POST /api/v1/admin/auth/login — entrada da Redação Conexão.
 * E-mail + senha (scrypt), rate limit por IP e cookie httpOnly.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(request, "admin-login", { limit: 10, windowMs: 5 * 60_000 });
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas tentativas. Aguarde alguns minutos.", 429);
  }
  if (!isSameOrigin(request)) {
    return apiError("invalid_origin", "Origem da requisição inválida.", 403);
  }

  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");

  if (!email || !password) {
    return adminRedirect(request, "/redacao/login?erro=" + encodeURIComponent("Informe e-mail e senha."));
  }

  const db = getDb();
  if (!db) {
    return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  }

  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  // Resposta idêntica para usuário inexistente e senha errada
  // (não vaza quais e-mails existem).
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return adminRedirect(request, "/redacao/login?erro=" + encodeURIComponent("E-mail ou senha incorretos."));
  }
  if (!user.isActive) {
    return adminRedirect(request, "/redacao/login?erro=" + encodeURIComponent("Usuário desativado. Fale com o administrador."));
  }
  if (!STAFF_ROLES.includes(user.role)) {
    return adminRedirect(request, "/redacao/login?erro=" + encodeURIComponent("Este perfil não tem acesso à Redação."));
  }

  const token = encodeSession({
    userId: user.id,
    name: user.name ?? user.email,
    role: user.role,
    expiresAt: Math.floor(Date.now() / 1000) + sessionTtlSeconds(),
  });

  await db
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, user.id));

  return adminRedirect(request, "/redacao", (response) => {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: sessionTtlSeconds(),
    });
  });
}

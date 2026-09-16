import { getSession, type Session } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/auth/permissions";
import { apiError } from "@/lib/api/response";

/**
 * GUARDA DAS ROTAS ADMIN — toda rota /api/v1/admin/* passa por aqui.
 * União discriminada: com sessão válida, `response` é null (e vice-versa)
 * — permite `if (!session) return response;` com narrowing total.
 */
export type GuardResult =
  | { session: Session; response: null }
  | { session: null; response: Response };

export async function guardAdminApi(...roles: string[]): Promise<GuardResult> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      response: apiError("unauthenticated", "Entre na Redação para continuar.", 401),
    };
  }
  if (!STAFF_ROLES.includes(session.role)) {
    return {
      session: null,
      response: apiError("forbidden", "Este perfil não tem acesso à Redação.", 403),
    };
  }
  if (roles.length > 0 && !roles.includes(session.role)) {
    return {
      session: null,
      response: apiError("forbidden", "Sem permissão para esta ação.", 403),
    };
  }
  return { session, response: null };
}

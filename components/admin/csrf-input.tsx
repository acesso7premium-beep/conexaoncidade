import { getCsrfToken } from "@/lib/auth/csrf";

/** Campo oculto com o token CSRF derivado da sessão (seção 61). */
export async function CsrfInput() {
  const token = await getCsrfToken();
  if (!token) return null;
  return <input type="hidden" name="_csrf" value={token} />;
}

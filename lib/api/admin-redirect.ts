import { NextResponse } from "next/server";

/**
 * Redirecionamento pós-formulário do CMS (303).
 * Formulários HTML nativos não consomem JSON — as rotas de mutação
 * redirecionam de volta para as páginas, com mensagens via query string.
 */
export function adminRedirect(
  request: Request,
  path: string,
  mutate?: (response: NextResponse) => void
) {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  mutate?.(response);
  return response;
}

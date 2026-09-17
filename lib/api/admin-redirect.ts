import { NextResponse } from "next/server";
import { siteConfig } from "@/lib/config";

/**
 * Redirecionamento pós-formulário do CMS (303).
 * Formulários HTML nativos não consomem JSON — as rotas de mutação
 * redirecionam de volta para as páginas, com mensagens via query string.
 * A URL base é SEMPRE a pública (siteConfig.url): atrás de proxy,
 * request.url enxerga o endereço interno (127.0.0.1:porta) — nunca
 * redirecionar o usuário para lá.
 */
export function adminRedirect(
  path: string,
  mutate?: (response: NextResponse) => void
) {
  const response = NextResponse.redirect(new URL(path, siteConfig.url), 303);
  mutate?.(response);
  return response;
}

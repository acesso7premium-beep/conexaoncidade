import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth/session";

/**
 * CSRF (seção 61) — token duplo-envio derivado da sessão (HMAC do cookie
 * de sessão). Sem cookie extra: páginas autenticadas embutem o token em
 * campo oculto; as rotas de mutação recalculam e comparam em tempo
 * constante. Login não usa CSRF (sem sessão ainda) — origem verificada.
 */

export async function getCsrfToken(): Promise<string | null> {
  const store = await cookies();
  const session = store.get(SESSION_COOKIE)?.value;
  if (!session) return null;
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`csrf:${session}`).digest("base64url");
}

export async function verifyCsrf(formValue: string | null): Promise<boolean> {
  const expected = await getCsrfToken();
  if (!expected || !formValue) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(formValue);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Origens legítimas do próprio site (PRT 023 P-023.1): o build de produção
 * assa NEXT_PUBLIC_SITE_URL = apex, mas o site é servido em
 * portal.conexaonacidade.com.br — comparar só contra o valor assado
 * quebrava o login da Redação com 403 invalid_origin. Aceita as duas
 * origens públicas + dev local; qualquer outra origem continua rejeitada
 * (mitigação CSRF preservada).
 */
const ALLOWED_ORIGIN_HOSTS: Set<string> = new Set(
  [
    process.env.NEXT_PUBLIC_SITE_URL,
    "https://portal.conexaonacidade.com.br",
    "https://conexaonacidade.com.br",
    "http://localhost:3000",
  ]
    .filter((u): u is string => Boolean(u))
    .map((u) => {
      try {
        return new URL(u).host;
      } catch {
        return null;
      }
    })
    .filter((h): h is string => h !== null)
);

/** Verifica o cabeçalho Origin/Referer para mitigar CSRF no login.
 *  Compara contra a lista de origens legítimas — atrás de proxy, request.url
 *  enxerga o endereço interno e nunca deve ser usado para esta checagem. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return ALLOWED_ORIGIN_HOSTS.has(new URL(origin).host);
  } catch {
    return false;
  }
}

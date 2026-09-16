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

/** Verifica o cabeçalho Origin/Referer para mitigar CSRF no login. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const host = new URL(request.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

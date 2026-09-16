import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/auth/crypto";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema/community";
import { eq } from "drizzle-orm";

/**
 * SESSÕES — cookie httpOnly assinado (HMAC, AUTH_SECRET).
 * Formato do token: base64url(JSON { uid, name, role, exp }) . assinatura
 */

export const SESSION_COOKIE = "conexao_session";
export const CSRF_COOKIE = "conexao_csrf";
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 horas

export interface Session {
  userId: string;
  name: string;
  role: string;
  expiresAt: number;
}

export function encodeSession(session: Session): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: session.userId,
      name: session.name,
      role: session.role,
      exp: session.expiresAt,
    })
  ).toString("base64url");
  return `${payload}.${signToken(payload)}`;
}

export function decodeSession(token: string): Session | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  if (!verifyToken(payload, signature)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      uid: string;
      name: string;
      role: string;
      exp: number;
    };
    if (!data.uid || !data.exp || data.exp < Date.now() / 1000) return null;
    return {
      userId: data.uid,
      name: data.name,
      role: data.role,
      expiresAt: data.exp,
    };
  } catch {
    return null;
  }
}

/** Lê a sessão do usuário logado (null quando não autenticado). */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = decodeSession(token);
  if (!session) return null;
  // Usuário ainda existe e está ativo?
  const db = getDb();
  if (db) {
    const user = await db.query.users.findFirst({ where: eq(users.id, session.userId) });
    if (!user || !user.isActive) return null;
  }
  return session;
}

/** Requer sessão com um dos perfis; lança erro tratado pelo chamador. */
export async function requireSession(...roles: string[]): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new SessionRequiredError();
  }
  if (roles.length > 0 && !roles.includes(session.role)) {
    throw new ForbiddenError(session.role);
  }
  return session;
}

export class SessionRequiredError extends Error {}
export class ForbiddenError extends Error {
  constructor(public role: string) {
    super(`Perfil ${role} não tem permissão.`);
  }
}

export function sessionTtlSeconds(): number {
  return SESSION_TTL_SECONDS;
}

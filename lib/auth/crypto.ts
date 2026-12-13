import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/**
 * SENHAS e ASSINATURAS (seção 61) — scrypt do Node (sem dependência
 * nativa) e HMAC-SHA256 para tokens de sessão.
 * Nunca armazenar senha em texto puro; comparação em tempo constante.
 */

const SCRYPT_KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt);
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hashHex) return false;
  const derived = await scrypt(password, salt);
  const expected = Buffer.from(hashHex, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function scrypt(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, SCRYPT_KEY_LENGTH, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

/** Assinatura HMAC de tokens (AUTH_SECRET obrigatório — seção 61). */
export function signToken(payload: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET não configurada.");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function verifyToken(payload: string, signature: string): boolean {
  try {
    const expected = signToken(payload);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

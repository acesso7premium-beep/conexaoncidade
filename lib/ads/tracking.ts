import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * TRACKING DE CLICKS (seções 48/50/51) — tokens HMAC opacos.
 * Nunca expor IDs incrementais sensíveis: o token é
 * base64url(HMAC(id)). Sem estado no servidor — verificável sem
 * tabela extra e resistente a adivinhação.
 */

export function createClickToken(campaignId: string, creativeId: string): string {
  const payload = `${campaignId}:${creativeId}`;
  return `${toBase64url(payload)}.${sign(payload)}`;
}

export function verifyClickToken(token: string): { campaignId: string; creativeId: string } | null {
  const [payloadB64, signature] = token.split(".");
  if (!payloadB64 || !signature) return null;
  const decoded = fromBase64url(payloadB64);
  // A assinatura cobre o payload CRU (mesma entrada do create).
  if (!timingSafeEqualStr(sign(decoded), signature)) return null;
  const [campaignId, creativeId] = decoded.split(":");
  if (!campaignId || !creativeId) return null;
  return { campaignId, creativeId };
}

/** Token de QR por campanha — aleatório e único (sem enumeração). */
export function createQrToken(): string {
  return randomUUID().replaceAll("-", "");
}

function sign(payload: string): string {
  const secret = process.env.AUTH_SECRET ?? "conexao-ads-dev-secret";
  return createHmac("sha256", secret).update(`ads:${payload}`).digest("base64url");
}

function toBase64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function fromBase64url(value: string): string {
  return Buffer.from(value, "base64url").toString();
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}

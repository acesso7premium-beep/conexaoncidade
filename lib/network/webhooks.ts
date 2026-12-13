/**
 * NETWORK — Assinatura de webhooks (C5 §17/§37).
 *
 * Webhooks assinados com HMAC-SHA256 sobre `timestamp.body`. Anti-replay:
 * timestamp fora da janela de ±5 min é REJEITADO. Assinatura inválida é
 * REJEITADA (TESTE 15 — webhooks falsificados).
 *
 * No banco (`partner_integrations.webhook_secret_hash`) guardamos o HASH
 * do segredo para referência/rotação; a VERIFICAÇÃO usa o segredo efêmero
 * disponível no emissor/receptor autorizado (nunca trafega em log).
 */
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

/** Gera um segredo e seu hash de referência (guarde o hash no banco). */
export function generateWebhookSecret(): { secret: string; secretHash: string } {
  const secret = randomBytes(32).toString("base64url");
  return { secret, secretHash: hashSecret(secret) };
}

export function hashSecret(secret: string): string {
  return createHmac("sha256", "conexao-webhook-hash").update(secret).digest("hex");
}

/** Assina um payload (canônico: timestamp + corpo). */
export function signWebhook(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("base64url");
}

/** Janela anti-replay (±5 min). */
export const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60_000;

/**
 * Verifica assinatura e janela de um webhook recebido.
 * Retorna false para assinatura inválida, replay ou payload adulterado.
 */
export function verifyWebhook(
  secret: string,
  timestamp: string,
  body: string,
  signature: string,
  nowMs: number = Date.now()
): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > WEBHOOK_REPLAY_WINDOW_MS) {
    return false; // replay/fora da janela
  }
  const expected = signWebhook(secret, timestamp, body);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

import { clientIp } from "@/lib/api/response";

/**
 * RATE LIMITING (seção 61) — janela fixa em memória, por IP.
 * Suficiente para a Fase 3 (instância única); a Fase 10 migra para
 * Redis com janelas deslizantes quando houver múltiplas instâncias.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Limpeza periódica para não crescer sem limite
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}, 60_000);

export interface RateLimitConfig {
  /** Máximo de requisições por janela. */
  limit: number;
  /** Janela em milissegundos. */
  windowMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitConfig = { limit: 120, windowMs: 60_000 };

/**
 * Verifica o limite. Retorna true quando permitido; false quando excedido.
 * A rota decide a resposta (429 com cabeçalho Retry-After).
 */
export function checkRateLimit(
  request: Request,
  scope: string,
  config: RateLimitConfig = DEFAULT_RATE_LIMIT
): { allowed: boolean; retryAfterSec: number } {
  const key = `${scope}:${clientIp(request)}`;
  const now = Date.now();

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + config.windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  bucket.count += 1;
  if (bucket.count > config.limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

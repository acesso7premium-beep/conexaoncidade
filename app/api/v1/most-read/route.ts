import { getMostRead } from "@/lib/analytics/analytics";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok } from "@/lib/api/response";

/**
 * GET /api/v1/most-read?periodo=agora|24h|7d|30d
 * Ranking REAL das mais lidas (seções 11/20) — agregação do analytics
 * interno, com anti-fraude na coleta.
 */
export async function GET(request: Request) {
  const rate = checkRateLimit(request, "most-read", { limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições. Tente novamente em instantes.", 429);
  }

  const { searchParams } = new URL(request.url);
  const periodo = searchParams.get("periodo") ?? "agora";

  if (!["agora", "24h", "7d", "30d"].includes(periodo)) {
    return apiError("invalid_period", "Período inválido. Use: agora, 24h, 7d ou 30d.", 400);
  }

  const items = await getMostRead(periodo as "agora");
  return ok({
    periodo,
    items,
    status: "ok",
  });
}

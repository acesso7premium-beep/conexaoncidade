import { apiError, ok } from "@/lib/api/response";
import { checkRateLimit } from "@/lib/api/rate-limit";

/**
 * GET /api/v1/most-read?periodo=agora|24h|7d|30d
 * Ranking das mais lidas (seção 11) — calculado pelo analytics interno
 * na Fase 15, com filtro de visualizações fraudulentas e refresh
 * repetitivo. Até lá, responde honestamente "não configurado".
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

  return ok({
    periodo,
    items: [],
    status: "unconfigured",
    message: "O ranking será calculado pelo analytics interno (Fase 15).",
  });
}

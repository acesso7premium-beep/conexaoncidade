import { getMostRead, recordArticleView } from "@/lib/analytics/analytics";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok } from "@/lib/api/response";

/**
 * POST /api/v1/analytics/view — registra visualização legítima de matéria.
 * Anti-fraude na coleta (seção 11): uma sessão conta 1 visualização por
 * matéria a cada 30 minutos — refresh repetitivo não infla o ranking.
 * Sem dados pessoais: apenas id da matéria + chave de sessão anônima.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(request, "analytics-view", { limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas requisições.", 429);
  }

  const body = (await request.json().catch(() => null)) as {
    articleId?: string;
    sessionKey?: string;
    device?: string;
  } | null;
  if (!body?.articleId || !body.sessionKey) {
    return apiError("invalid_payload", "articleId e sessionKey são obrigatórios.", 400);
  }

  await recordArticleView({
    articleId: body.articleId,
    sessionKey: body.sessionKey.slice(0, 100),
    device: body.device?.slice(0, 50) ?? null,
  });
  return ok({ recorded: true });
}

export const runtime = "nodejs";

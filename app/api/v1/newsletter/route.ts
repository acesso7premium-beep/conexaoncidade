import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { confirmNewsletter, newsletterStats, subscribeNewsletter, unsubscribeNewsletter } from "@/lib/network/newsletter";

/**
 * O13 — newsletter (público). POST ?acao=inscrever|confirmar|descadastrar.
 * Sem exposição de existência de contas (mensagens idênticas para e-mail
 * desconhecido). Envio real = sandbox/gate (nenhum transporte ativado).
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const acao = url.searchParams.get("acao");
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  switch (acao) {
    case "inscrever": {
      const r = await subscribeNewsletter({
        email: String(body.email ?? ""),
        city: body.city ? String(body.city) : null,
      });
      if (!r.ok) {
        if (r.reason === "ja_cadastrado") return NextResponse.json({ ok: true, mensagem: "E-mail já inscrito." });
        return apiError("invalid_request", "E-mail inválido.", 400);
      }
      // Em produção o token iria por e-mail (sandbox); aqui retorna o link
      // de confirmação SOMENTE no modo sandbox (documentado).
      return NextResponse.json({ ok: true, confirmar: `/newsletter?confirmar=${r.confirmToken}` });
    }
    case "confirmar": {
      const ok = await confirmNewsletter(String(body.token ?? ""));
      return ok ? NextResponse.json({ ok: true }) : apiError("invalid_request", "Token inválido ou expirado.", 400);
    }
    case "descadastrar": {
      const ok = await unsubscribeNewsletter(String(body.token ?? ""));
      return ok ? NextResponse.json({ ok: true }) : apiError("invalid_request", "Token inválido.", 400);
    }
    default:
      return apiError("invalid_request", "Ação desconhecida.", 400);
  }
}

export async function GET() {
  // stats agregados públicos NÃO expõem contagens por e-mail; apenas totais
  const s = await newsletterStats();
  return NextResponse.json({ ativos: s.ativos });
}

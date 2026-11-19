import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/social/shares — ponte para o compartilhamento INTERNO na
 * rede do ecossistema (integração EXISTENTE: POST /api/social-conexao/shares
 * do Conexão ID, restrita a perfis editoriais autenticados — PRT 024 E4).
 *
 * O portal NÃO guarda a sessão do Conexão ID (o token vive no localStorage
 * do ID, outro domínio). O cabeçalho Authorization do visitante, SE
 * existir, é repassado; sem ele o backend responde 401 e o cliente exibe
 * a mensagem honesta com acesso à conta. Nada é inventado aqui: nenhum
 * ator de serviço, nenhuma postagem automática, nenhum token impresso.
 *
 * A resposta carrega apenas o status HTTP do backend — nunca o `detail`
 * original (não vazar mensagens internas para o público).
 */

interface ShareBody {
  article_slug?: unknown;
  article_title?: unknown;
  article_link?: unknown;
}

export async function POST(request: NextRequest) {
  let body: ShareBody;
  try {
    body = (await request.json()) as ShareBody;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (
    typeof body.article_slug !== "string" ||
    typeof body.article_title !== "string" ||
    typeof body.article_link !== "string"
  ) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const apiUrl = process.env.CONEXAO_ID_URL ?? "http://127.0.0.1:8102";

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const auth = request.headers.get("authorization");
  if (auth) headers.Authorization = auth;

  try {
    const res = await fetch(`${apiUrl}/api/social-conexao/shares`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        article_slug: body.article_slug,
        article_title: body.article_title,
        article_link: body.article_link,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    return NextResponse.json({ ok: res.ok }, { status: res.status });
  } catch {
    // Backend inacessível — indisponibilidade honesta, sem retry silencioso.
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}

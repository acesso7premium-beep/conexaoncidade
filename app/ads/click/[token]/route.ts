import { NextResponse } from "next/server";
import { resolveClick, safeRedirectTarget } from "@/lib/ads/events";

/**
 * GET /ads/click/{token} — redirect rastreável (seção 48).
 * Token HMAC opaco (nunca ID incremental); registra o clique e
 * redireciona apenas para destino http/https válido (sem open redirect).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const resolved = await resolveClick(token, {
    page: request.headers.get("referer") ?? undefined,
    userAgent: request.headers.get("user-agent"),
  });

  const target = safeRedirectTarget(
    resolved?.whatsapp
      ? `https://wa.me/${resolved.whatsapp.replace(/\D/g, "")}`
      : resolved?.urlTarget ?? null
  );
  if (!target) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.redirect(target);
}

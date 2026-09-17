import { NextResponse } from "next/server";
import { recordQrScan, safeRedirectTarget } from "@/lib/ads/events";

/**
 * GET /ads/qr/{token} — QR Code exclusivo por campanha (seção 50).
 * Registra o scan (qr_scans) e redireciona ao destino da campanha.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const result = await recordQrScan(token);
  const target = safeRedirectTarget(result?.urlTarget ?? null);
  return NextResponse.redirect(target ? target : new URL("/", request.url).toString());
}

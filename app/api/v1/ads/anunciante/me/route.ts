import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { loadPainelAnunciante } from "@/lib/comercial/janela2/painel-loader";

/**
 * PRT 020 ADENDO 012 — FASE D: painel real do anunciante (API).
 * Mesma lógica da página /conta/anunciante (loader compartilhado) —
 * autorização no servidor por vínculo Conexão ID; nenhuma divergência.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: { code: "nao_autenticado" } }, { status: 401 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  const payload = await loadPainelAnunciante(db, session.userId);
  return NextResponse.json(payload);
}

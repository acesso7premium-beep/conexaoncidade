import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { adHistoryViews } from "@/lib/db/schema/comercial";
import { historyViewDedupKey } from "@/lib/ads/history-controls";

/**
 * PRT 020 ADENDO 001 — REGISTRO DE VISUALIZAÇÃO HISTÓRICA.
 * Métrica SEPARADA das impressões comerciais atuais (tabela própria,
 * imutável). Sem PII: chave de dedup anônima (visitante+dia) e rate
 * limit por IP via tabela leads? Não — rate limit simples por chave.
 * Só registra exibição REAL de peça original do período.
 */
export async function POST(request: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: "invalid_json" } }, { status: 400 });
  }

  const campaignId = String(body.campaignId ?? "").trim();
  const slotNumber = Number(body.slotNumber);
  const ano = Number(body.ano);
  const mes = Number(body.mes);
  const visitor = String(body.visitor ?? "").slice(0, 64).trim();
  if (
    !campaignId ||
    !Number.isFinite(slotNumber) ||
    !Number.isFinite(ano) || !Number.isFinite(mes) ||
    mes < 1 || mes > 12 ||
    !visitor ||
    !/^[a-zA-Z0-9_-]{8,64}$/.test(visitor)
  ) {
    return NextResponse.json({ error: { code: "invalid_payload" } }, { status: 400 });
  }

  const windowDay = new Date().toISOString().slice(0, 10);
  const dedupKey = historyViewDedupKey(campaignId, slotNumber, ano, mes, visitor, windowDay);

  await db
    .insert(adHistoryViews)
    .values({ campaignId, slotNumber, month: mes, year: ano, dedupKey })
    .onConflictDoNothing({ target: adHistoryViews.dedupKey });

  return NextResponse.json({ ok: true });
}

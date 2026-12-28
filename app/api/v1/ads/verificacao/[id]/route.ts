import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { reportDrafts } from "@/lib/db/schema/comercial";
import { eq } from "drizzle-orm";

/**
 * PRT 020 ADENDO 004 (FASE F) — VERIFICAÇÃO DE VERSÃO DE DOSSÊI/
 * RELATÓRIO por identificador opaco (backend do futuro QR). Expõe
 * SOMENTE versão/hash/estado e metadados mínimos — nunca o documento,
 * dados fiscais, destinatários ou armazenamento. Hash/QR NÃO é
 * assinatura digital nem prova de veiculação.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{}> }
) {
  const { id } = (await context.params) as { id?: string };
  if (!id || !/^[0-9a-f-]{8,64}$/i.test(id)) {
    return NextResponse.json({ error: { code: "identificador_invalido" } }, { status: 400 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  const draft = await db.query.reportDrafts.findFirst({ where: eq(reportDrafts.id, id) });
  if (!draft) {
    return NextResponse.json({ error: { code: "nao_encontrado" } }, { status: 404 });
  }

  const contentHash = createHash("sha256")
    .update(JSON.stringify(draft.data ?? {}))
    .digest("hex");
  return NextResponse.json({
    identificador: draft.id,
    tipo: draft.kind,
    versao: draft.frozen ? "EMITIDO" : "RASCUNHO",
    congeladoEm: draft.frozenAt,
    hashConteudo: contentHash,
    aviso: "Verificação de versão apenas — este endpoint não expõe o documento.",
  });
}

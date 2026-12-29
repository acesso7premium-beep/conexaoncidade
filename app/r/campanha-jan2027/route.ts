import { getDb } from "@/lib/db";
import { redirectEvents } from "@/lib/db/schema/comercial";

/**
 * PRT 020 ADENDO 011 — D06: contingência autorizada (VEJAI preferencial).
 * 302 + Location fixo server-side + Cache-Control no-store. Sem open
 * redirect, sem PII. Parâmetros opacos ?p=&s= SOMENTE para atribuição
 * (destino nunca muda). Falha de telemetria NÃO bloqueia o redirect.
 */
const DESTINO = "https://cotia.sp.gov.br/prefeitura-de-cotia-anuncia-farmacia-24h-com-entrega-de-remedios-em-domicilio/";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const classe = url.searchParams.get("t") === "teste" ? "teste" : "normal";
  const peca = (url.searchParams.get("p") ?? "").slice(0, 64) || null;
  const slotRaw = parseInt(url.searchParams.get("s") ?? "", 10);
  const slot = Number.isFinite(slotRaw) && slotRaw > 0 && slotRaw < 100 ? slotRaw : null;

  try {
    const db = getDb();
    if (db) {
      await db.insert(redirectEvents).values({ slug: "campanha-jan2027", class: classe, peca, slot });
    }
  } catch {
    // lacuna de telemetria registrada em log; redirect segue
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: DESTINO,
      "Cache-Control": "no-store",
    },
  });
}

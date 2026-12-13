/**
 * API NETWORK — diretório público de veículos parceiros (C6 §23)
 * e redes temáticas (C8).
 */
import { NextRequest, NextResponse } from "next/server";
import { eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishers } from "@/lib/db/schema/network";
import { thematicNetworks, thematicEditions } from "@/lib/db/schema/journalistic";
import { apiError } from "@/lib/api/response";

/** GET /api/v1/network/rede — diretório de veículos habilitados/ativos. */
export async function GET() {
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const veiculos = await db
    .select()
    .from(publishers)
    .where(inArray(publishers.status, ["ativo", "habilitado"]));
  const redes = await db
    .select()
    .from(thematicNetworks)
    .where(or(eq(thematicNetworks.status, "configurado"), eq(thematicNetworks.status, "ativo")));
  const edicoes = await db.select().from(thematicEditions);
  return NextResponse.json({
    veiculos: veiculos.map((v) => ({
      id: v.id,
      name: v.name,
      slug: v.slug,
      kind: v.kind,
      externalDomain: v.externalDomain,
      logoUrl: v.logoUrl,
      editorias: v.editorias,
    })),
    redes: redes.map((r) => ({
      key: r.key,
      name: r.name,
      slug: r.slug,
      categories: r.categories,
      description: r.description,
    })),
    edicoes: edicoes.map((e) => ({ networkId: e.networkId, territoryId: e.territoryId, status: e.status })),
  });
}

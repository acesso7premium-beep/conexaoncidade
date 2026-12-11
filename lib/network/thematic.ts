/**
 * NETWORK — Redes temáticas (C8 §29).
 *
 * 12 redes planejadas configuradas como RECURSOS MULTIPORTAL (uma
 * configuração por rede, edições municipais sob demanda) — nunca 12
 * aplicações nem milhares de páginas vazias em massa.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { thematicEditions, thematicNetworks } from "@/lib/db/schema/journalistic";
import { writeAuditEvent } from "@/lib/network/audit";

export interface ThematicNetworkDef {
  key: string;
  name: string;
  slug: string;
  categories: string[];
  description: string;
}

/** As 12 redes planejadas (§29) — nomes validados nos documentos originais. */
export const THEMATIC_NETWORKS: ThematicNetworkDef[] = [
  { key: "conexao", name: "Conexão", slug: "conexao", categories: ["cidades", "servicos"], description: "Rede principal do Ecossistema Conexão." },
  { key: "povo", name: "Povo", slug: "povo", categories: ["comunidade", "cidadania"], description: "Voz da comunidade e cidadania." },
  { key: "saude", name: "Saúde", slug: "saude", categories: ["saude", "utilidade-publica"], description: "Saúde pública, campanhas e serviços." },
  { key: "educa", name: "Educa", slug: "educa", categories: ["educacao", "cursos"], description: "Educação, escolas e formação." },
  { key: "empreendedores", name: "Empreendedores", slug: "empreendedores", categories: ["negocios", "economia"], description: "Negócios e empreendedorismo." },
  { key: "radar-politico", name: "Radar Político", slug: "radar-politico", categories: ["politica"], description: "Cobertura política regional." },
  { key: "esporte", name: "Esporte", slug: "esporte", categories: ["esporte"], description: "Esporte e lazer." },
  { key: "cultura", name: "Cultura", slug: "cultura", categories: ["cultura", "eventos"], description: "Cultura, arte e agenda." },
  { key: "cidade", name: "Cidade", slug: "cidade", categories: ["cidades", "transito"], description: "Cotidiano urbano e serviços municipais." },
  { key: "brasileiro", name: "Brasileiro", slug: "brasileiro", categories: ["brasil", "nacional"], description: "Cobertura nacional." },
  { key: "eventos", name: "Eventos", slug: "eventos", categories: ["eventos", "agenda"], description: "Agenda e cobertura de eventos." },
  { key: "turismo", name: "Turismo", slug: "turismo", categories: ["turismo", "cultura"], description: "Turismo e destinos." },
];

/** Semeia as 12 redes (idempotente). */
export async function seedThematicNetworks(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  let n = 0;
  for (const def of THEMATIC_NETWORKS) {
    const rows = await db
      .insert(thematicNetworks)
      .values({
        key: def.key,
        name: def.name,
        slug: def.slug,
        categories: def.categories,
        description: def.description,
        status: "configurado",
        config: {},
      })
      .onConflictDoNothing()
      .returning({ id: thematicNetworks.id });
    n += rows.length;
  }
  return n;
}

/** Provisiona uma edição municipal de rede temática (SOB DEMANDA). */
export async function provisionEdition(
  networkKey: string,
  territoryId: string
): Promise<{ id: string; provisioned: boolean }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const network = await db.query.thematicNetworks.findFirst({
    where: eq(thematicNetworks.key, networkKey),
  });
  if (!network) throw new Error(`Rede temática ${networkKey} inexistente`);
  const existing = await db.query.thematicEditions.findFirst({
    where: and(
      eq(thematicEditions.networkId, network.id),
      eq(thematicEditions.territoryId, territoryId)
    ),
  });
  if (existing) return { id: existing.id, provisioned: false };
  const [row] = await db
    .insert(thematicEditions)
    .values({ networkId: network.id, territoryId, status: "configurado", contentConfig: {} })
    .returning({ id: thematicEditions.id });
  await writeAuditEvent({
    resource: "thematic_edition",
    resourceId: row.id,
    action: "provisionada",
    delta: { networkKey, territoryId },
  });
  return { id: row.id, provisioned: true };
}

/** Edições ativas de uma rede. */
export async function listEditions(networkKey: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const network = await db.query.thematicNetworks.findFirst({
    where: eq(thematicNetworks.key, networkKey),
  });
  if (!network) return [];
  return db.select().from(thematicEditions).where(eq(thematicEditions.networkId, network.id));
}

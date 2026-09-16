import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { topics } from "@/lib/db/schema/taxonomy";

/** Dados de temas (Fase 6) — temas existem apenas no banco. */
export interface TopicData {
  slug: string;
  name: string;
  description: string | null;
}

export async function getTopicBySlugData(slug: string): Promise<TopicData | null> {
  const db = getDb();
  if (!db) return null;
  try {
    const row = await db.query.topics.findFirst({ where: eq(topics.slug, slug) });
    if (!row) return null;
    return { slug: row.slug, name: row.name, description: row.description };
  } catch {
    // Sem banco acessível, o tema não existe para o visitante — 404 honesto.
    return null;
  }
}

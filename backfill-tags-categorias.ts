/**
 * BACKFILL — categorias + tags (PADRÃO CONEXÃO DE NOTÍCIAS §15/§16).
 * Para cada artigo publicado sem categoria, classifica pelo título/conteúdo
 * (taxonomia do portal) e grava categoria + tags (cidade → Cotia → temas).
 * Idempotente: saveTags substitui; categoria só quando ainda é nula.
 * Uso: npx tsx backfill-tags-categorias.ts [--limit N]
 */
import { and, eq, isNull } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { categories, cities } from "@/lib/db/schema/taxonomy";
import { classifyArticle } from "@/lib/editorial/classify";
import { saveTags } from "@/lib/services/article-service";

async function main() {
  const limitIdx = process.argv.indexOf("--limit");
  const limit = limitIdx >= 0 ? parseInt(process.argv[limitIdx + 1], 10) || null : null;
  const force = process.argv.includes("--force"); // reclassifica todos os publicados

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const where = force ? eq(articles.status, "publicada") : and(isNull(articles.categoryId), eq(articles.status, "publicada"));
  const rows = await db.query.articles.findMany({
    where,
    orderBy: (t, { asc }) => [asc(t.createdAt)],
    ...(limit ? { limit } : {}),
  });

  if (rows.length === 0) {
    console.log("Nenhum artigo publicado para classificar.");
    process.exit(0);
  }

  let classificados = 0;
  for (const a of rows) {
    const city = a.cityId
      ? await db.query.cities.findFirst({ where: eq(cities.id, a.cityId) })
      : null;
    const cls = classifyArticle({
      title: a.title,
      content: a.content,
      cityName: city?.name ?? null,
    });
    const category = await db.query.categories.findFirst({
      where: eq(categories.slug, cls.categorySlug),
    });
    if (category && (force || !a.categoryId)) {
      await db
        .update(articles)
        .set({ categoryId: category.id })
        .where(eq(articles.id, a.id));
    }
    await saveTags(db, a.id, cls.tagNames);
    classificados += 1;
    console.log(`✓ [${cls.categorySlug}] ${cls.tagNames.join(", ")} — ${a.title.slice(0, 50)}`);
  }

  console.log(`RESUMO: ${classificados} artigos classificados`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

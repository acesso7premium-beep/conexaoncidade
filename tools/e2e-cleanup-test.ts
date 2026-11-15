/**
 * LIMPEZA DO E2E CONTROLADO: remove o artigo de teste e derivados
 * (traduções/jobs caem por cascade; story e slides são removidos explícitos).
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { webstories, webstorySlides } from "@/lib/db/schema/media";

const SLUG = "teste-operacional-distribuicao-1790789840889";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const art = await db.query.articles.findFirst({ where: eq(articles.slug, SLUG) });
  if (!art) {
    console.log("Artigo de teste já removido.");
    process.exit(0);
  }

  const stories = await db
    .select({ id: webstories.id })
    .from(webstories)
    .where(eq(webstories.articleId, art.id));
  for (const s of stories) {
    await db.delete(webstorySlides).where(eq(webstorySlides.webstoryId, s.id));
    await db.delete(webstories).where(eq(webstories.id, s.id));
  }
  await db.delete(articles).where(eq(articles.id, art.id)); // cascade: traduções + jobs

  const still = await db.query.articles.findFirst({ where: eq(articles.slug, SLUG) });
  console.log(
    still
      ? "FALHOU — artigo ainda existe."
      : `✓ Artigo ${art.id} e derivados removidos (${stories.length} story/ies).`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

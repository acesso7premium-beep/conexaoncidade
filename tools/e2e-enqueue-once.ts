/**
 * ONE-OFF de teste E2E: enfileira Web Story + EN + ES + Conexão ID para
 * uma notícia publicada e processa imediatamente (mesmo caminho do cron).
 */
import { desc, eq } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { enqueueDistributionJob } from "@/lib/jobs";
import { runPendingJobs } from "@/lib/jobs";
import { getSystemActor } from "@/lib/editorial/autoapprove";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const article = await db.query.articles.findFirst({
    where: eq(articles.status, "publicada"),
    orderBy: [desc(articles.publishedAt)],
  });
  if (!article) throw new Error("Nenhuma notícia publicada.");

  const actor = await getSystemActor();
  console.log(`Notícia alvo: "${article.title.slice(0, 70)}" (${article.id})`);

  for (const channel of ["webstory", "translate_en", "translate_es", "conexao_id"]) {
    const result = await enqueueDistributionJob(article.id, channel, actor.actorId);
    console.log(`${result.created ? "✓ enfileirado" : "• já existia"} ${channel}`);
  }

  const processed = await runPendingJobs(20);
  console.log(`\nRunner: ${processed.processed} jobs processados.`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

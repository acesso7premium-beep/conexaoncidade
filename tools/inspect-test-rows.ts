/** Diagnóstico: restos do artigo de teste após a limpeza. */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations, distributionJobs } from "@/lib/db/schema/distribution";
import { webstories } from "@/lib/db/schema/media";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const like = "teste-operacional-distribuicao-%";
  const arts = await db.select({ id: articles.id, slug: articles.slug }).from(articles).where(sql`${articles.slug} LIKE ${like}`);
  const trs = await db.select({ id: articleTranslations.id, slug: articleTranslations.slug, status: articleTranslations.status }).from(articleTranslations).where(sql`${articleTranslations.slug} LIKE ${like}`);
  const stories = await db.select({ id: webstories.id, slug: webstories.slug, status: webstories.status, articleId: webstories.articleId }).from(webstories).where(sql`${webstories.slug} LIKE ${like}`);
  const jobs = await db.select({ id: distributionJobs.id, channel: distributionJobs.channel, status: distributionJobs.status, articleId: distributionJobs.articleId }).from(distributionJobs);
  const badJobs = await db.select({ id: distributionJobs.id, articleId: distributionJobs.articleId, channel: distributionJobs.channel, status: distributionJobs.status, error: distributionJobs.error }).from(distributionJobs).where(sql`${distributionJobs.status} IN ('erro','nao_configurado')`);
  console.log(JSON.stringify({ articles: arts, translations: trs, stories, jobsTotal: jobs.length, problematicJobs: badJobs }, null, 2));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });

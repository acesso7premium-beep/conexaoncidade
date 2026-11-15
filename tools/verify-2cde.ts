import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import postgres from "postgres";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
  const rows = await sql`
    SELECT a.slug, a.status, a.source_system, a.source_article_id,
           (SELECT count(*) FROM article_versions v WHERE v.article_id = a.id) AS versoes
    FROM articles a
    WHERE a.source_system = 'portalbsf' AND a.source_article_id = 'cmuunu3fh0001lncaxgcz9336'
  `;
  const total = await sql`SELECT count(*) AS n FROM articles WHERE source_system='portalbsf' AND source_article_id='cmuunu3fh0001lncaxgcz9336'`;
  console.log(JSON.stringify({ total: Number(total[0].n), rows }, null, 1));
  await sql.end();
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

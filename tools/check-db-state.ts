import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import postgres from "postgres";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
  const blocked = await sql`SELECT count(*) AS n FROM pg_locks WHERE NOT granted AND pid <> pg_backend_pid()`;
  const cols = await sql`SELECT column_name FROM information_schema.columns WHERE table_name='articles' AND table_schema='public' ORDER BY ordinal_position`;
  const cnt = await sql`SELECT count(*) AS n FROM articles`;
  console.log(JSON.stringify({
    blockedLocks: Number(blocked[0].n),
    hasSourceSystem: cols.some((r) => r.column_name === "source_system"),
    hasSourceArticleId: cols.some((r) => r.column_name === "source_article_id"),
    articles: Number(cnt[0].n),
    columns: cols.map((r) => r.column_name).length,
  }));
  await sql.end();
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

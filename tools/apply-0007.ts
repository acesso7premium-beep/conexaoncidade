import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import postgres from "postgres";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
  const applied = await sql`SELECT * FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 3`;
  console.log("drizzle_migrations:", JSON.stringify(applied.map((r) => ({ hash: r.hash, created_at: r.created_at }))));
  // aplicação determinística e idempotente
  await sql.unsafe(`ALTER TABLE "articles" ADD COLUMN IF NOT EXISTS "source_system" text`);
  await sql.unsafe(`ALTER TABLE "articles" ADD COLUMN IF NOT EXISTS "source_article_id" text`);
  await sql.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "articles_source_identity_idx" ON "articles" ("source_system", "source_article_id") WHERE "source_system" IS NOT NULL AND "source_article_id" IS NOT NULL`);
  const cols = await sql`SELECT column_name FROM information_schema.columns WHERE table_name='articles' AND table_schema='public' ORDER BY ordinal_position`;
  console.log("hasSourceSystem:", cols.some((r) => r.column_name === "source_system"));
  console.log("hasSourceArticleId:", cols.some((r) => r.column_name === "source_article_id"));
  console.log("colunas agora:", cols.length);
  await sql.end();
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

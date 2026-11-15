import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import postgres from "postgres";
import fs from "fs";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
  const cnt = await sql`SELECT count(*) AS n FROM articles`;
  const cols = await sql`SELECT column_name || ' ' || data_type AS c FROM information_schema.columns WHERE table_name='articles' AND table_schema='public' ORDER BY ordinal_position`;
  const out = [
    "-- snapshot pre-0007 (GATE 2C — FASE 2 Conexão News)",
    "-- artigos: " + cnt[0].n,
    "-- colunas:",
    ...cols.map((r) => "--   " + r.c),
  ];
  fs.writeFileSync("/root/backups/articles-schema-pre-0007.txt", out.join("\n"));
  console.log("snapshot ok, artigos:", cnt[0].n);
  await sql.end();
  process.exit(0);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

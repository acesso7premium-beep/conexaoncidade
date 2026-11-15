import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { services } from "@/lib/db/schema/editorial";

async function main() {
  const db = getDb();
  if (!db) throw new Error("banco");
  const rows = await db
    .select({ slug: services.slug, name: services.name, isActive: services.isActive, url: services.url })
    .from(services)
    .orderBy(sql`${services.slug}`);
  console.log(JSON.stringify(rows, null, 1));
  process.exit(0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

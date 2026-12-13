import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { events } from "@/lib/db/schema/editorial";
async function main() {
  const db = getDb();
  if (!db) throw new Error("banco");
  const rows = await db.select({ total: sql`count(*)::int`, minDate: sql`min(${events.date})::text`, maxDate: sql`max(${events.date})::text`, active: sql`count(*) FILTER (WHERE ${events.isActive})::int` }).from(events);
  console.log(JSON.stringify(rows));
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

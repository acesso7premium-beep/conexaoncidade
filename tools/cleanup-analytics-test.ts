import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import { sql, and, isNull, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema/business";
async function main() {
  const db = getDb();
  if (!db) throw new Error("banco");
  const removed = await db.delete(analyticsEvents).where(and(
    inArray(analyticsEvents.eventType, ["menu_open", "bottom_nav_click"]),
    isNull(analyticsEvents.sessionId),
    sql`${analyticsEvents.createdAt} > now() - interval '15 minutes'`
  )).returning({ id: analyticsEvents.id });
  console.log("removidos (teste):", removed.length);
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

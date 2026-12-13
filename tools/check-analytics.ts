import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.production" });
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema/business";
async function main() {
  const db = getDb();
  if (!db) throw new Error("banco");
  const rows = await db.select({ eventType: analyticsEvents.eventType, device: analyticsEvents.device, payload: analyticsEvents.payload }).from(analyticsEvents).orderBy(desc(analyticsEvents.createdAt)).limit(5);
  console.log(JSON.stringify(rows, null, 1));
  process.exit(0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

-- ROLLBACK 0028 (PRT 020) — reversível, idempotente.
--> statement-breakpoint
ALTER TABLE "ad_proposals" DROP COLUMN IF EXISTS "lead_id";
--> statement-breakpoint
DROP TABLE IF EXISTS "ad_packages";
--> statement-breakpoint
DROP TABLE IF EXISTS "ad_slot_configs";

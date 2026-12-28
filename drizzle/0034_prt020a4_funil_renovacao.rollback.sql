-- ROLLBACK 0034 — reversível, idempotente.
--> statement-breakpoint
DROP TABLE IF EXISTS "ad_renewal_requests";
--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "updated_at";
--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "attributed_to";
--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "stage";

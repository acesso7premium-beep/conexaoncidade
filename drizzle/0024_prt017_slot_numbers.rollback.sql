--> statement-breakpoint
DROP INDEX IF EXISTS "ad_slots_number_unique";--> statement-breakpoint
ALTER TABLE "public"."ad_slots" DROP COLUMN IF EXISTS "number";

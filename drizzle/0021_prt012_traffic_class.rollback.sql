-- ROLLBACK 0021 — remove a coluna (reversível; eventos preservados).
ALTER TABLE "public"."ad_events" DROP COLUMN IF EXISTS "traffic_class";

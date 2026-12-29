-- ROLLBACK 0037 (aditivo, reversível): remove apenas o que esta migração criou.

DROP TABLE IF EXISTS "ad_schedule_trail";

ALTER TABLE "ad_campaigns"
  DROP COLUMN IF EXISTS "paused_at",
  DROP COLUMN IF EXISTS "closed_at",
  DROP COLUMN IF EXISTS "closed_reason",
  DROP COLUMN IF EXISTS "schedule_hash",
  DROP COLUMN IF EXISTS "schedule_job_id";

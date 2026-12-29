-- PRT 020 ADENDO 012 (FASE A) — AGENDAMENTO PUBLICITÁRIO.
-- ADITIVA: novas colunas em ad_campaigns + trilha imutável de decisões.
-- Nenhuma tabela editorial é tocada; nenhum enum novo é criado.

ALTER TABLE "ad_campaigns"
  ADD COLUMN "paused_at" timestamp with time zone,
  ADD COLUMN "closed_at" timestamp with time zone,
  ADD COLUMN "closed_reason" text,
  ADD COLUMN "schedule_hash" text,
  ADD COLUMN "schedule_job_id" uuid;

CREATE TABLE "ad_schedule_trail" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid NOT NULL,
  "action" text NOT NULL,
  "actor_user_id" text,
  "actor_role" text,
  "scope_snapshot" jsonb,
  "scope_hash" text,
  "scheduled_for" timestamp with time zone,
  "approval_id" uuid,
  "executed_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by" text,
  "reason" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX "ad_schedule_trail_campaign_idx" ON "ad_schedule_trail" ("campaign_id", "created_at");

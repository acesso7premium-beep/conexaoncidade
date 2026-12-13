-- ROLLBACK PRT 007 — restaura o estado pré-0017.
-- Observações:
-- 1) Valores de enum NÃO são removidos (campanha com status arquivada/restaurada
--    bloquearia a remoção) — o tipo é recriado SEM os novos valores e as campanhas
--    que os usam voltam para 'encerrada' antes da troca.
-- 2) As datas separadas (display_*, registered_at, republished_at) são descartadas;
--    a vigência original (starts_at/ends_at) NUNCA foi alterada por esta migração.
--> statement-breakpoint
UPDATE "public"."ad_campaigns" SET "status" = 'encerrada' WHERE "status" IN ('arquivada','restaurada');--> statement-breakpoint
DROP INDEX IF EXISTS "campaigns_display_idx";--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "republished_at";--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "registered_at";--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "display_ends_at";--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "display_starts_at";--> statement-breakpoint
ALTER TYPE "public"."campaign_status" RENAME TO "campaign_status_old";--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('rascunho','aguardando','agendada','ativa','pausada','encerrada','cancelada','sem_criativo','erro');--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ALTER COLUMN "status" TYPE "public"."campaign_status" USING "status"::text::"public"."campaign_status";--> statement-breakpoint
DROP TYPE "public"."campaign_status_old";--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."starts_at" IS NULL;--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."ends_at" IS NULL;

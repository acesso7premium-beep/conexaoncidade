-- PRT 012 ADENDO 003 — O13 — newsletter: EXTENSÃO da estrutura existente (community)
-- (não cria tabela duplicada). Aditivo e reversível.
ALTER TYPE "public"."subscriber_status" ADD VALUE IF NOT EXISTS 'pendente_confirmacao';
--> statement-breakpoint
ALTER TABLE "public"."newsletter_subscribers" ADD COLUMN IF NOT EXISTS "city" text;
--> statement-breakpoint
ALTER TABLE "public"."newsletter_subscribers" ADD COLUMN IF NOT EXISTS "confirm_token_hash" text;
--> statement-breakpoint
COMMENT ON COLUMN "public"."newsletter_subscribers"."confirm_token_hash" IS 'O13: token de confirmação armazenado apenas como SHA-256';

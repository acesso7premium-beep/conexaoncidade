-- Rollback 0022: remove colunas (o valor do enum fica — remoção de enum exige rewrite, documentado)
ALTER TABLE "public"."newsletter_subscribers" DROP COLUMN IF EXISTS "city";
ALTER TABLE "public"."newsletter_subscribers" DROP COLUMN IF EXISTS "confirm_token_hash";

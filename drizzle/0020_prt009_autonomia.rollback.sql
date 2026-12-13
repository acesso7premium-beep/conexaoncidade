-- ROLLBACK PRT 009 (migração 0020) — restaura o estado pré-0020.
-- Observações:
-- 1) Valores de enum NÃO são removidos diretamente (artigos nos novos status
--    bloqueariam) — antes da troca, artigos em republicada/restaurada voltam a
--    publicada e pausada/encerrada voltam a arquivada.
-- 2) As colunas de datas separadas são descartadas; published_at (data original)
--    NUNCA foi alterada por esta migração.
--> statement-breakpoint
UPDATE "public"."articles" SET "status" = 'publicada' WHERE "status" IN ('republicada','restaurada');--> statement-breakpoint
UPDATE "public"."articles" SET "status" = 'arquivada' WHERE "status" IN ('pausada','encerrada');--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "is_pinned";--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" DROP COLUMN IF EXISTS "gallery_visible";--> statement-breakpoint
DROP INDEX IF EXISTS "articles_display_idx";--> statement-breakpoint
ALTER TABLE "public"."articles" DROP COLUMN IF EXISTS "restored_at";--> statement-breakpoint
ALTER TABLE "public"."articles" DROP COLUMN IF EXISTS "archived_at";--> statement-breakpoint
ALTER TABLE "public"."articles" DROP COLUMN IF EXISTS "display_ends_at";--> statement-breakpoint
ALTER TABLE "public"."articles" DROP COLUMN IF EXISTS "display_starts_at";--> statement-breakpoint
ALTER TABLE "public"."articles" DROP COLUMN IF EXISTS "republished_at";--> statement-breakpoint
ALTER TYPE "public"."article_status" RENAME TO "article_status_old";--> statement-breakpoint
CREATE TYPE "public"."article_status" AS ENUM('rascunho','em_apuracao','em_redacao','em_revisao','aprovada','agendada','publicada','atualizada','arquivada');--> statement-breakpoint
ALTER TABLE "public"."articles" ALTER COLUMN "status" TYPE "public"."article_status" USING "status"::text::"public"."article_status";--> statement-breakpoint
DROP TYPE "public"."article_status_old";--> statement-breakpoint
COMMENT ON COLUMN "public"."articles"."published_at" IS NULL;

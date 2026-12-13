-- PRT 007 — RESTAURAÇÃO PUBLICITÁRIA E LIBERDADE DE PUBLICAÇÃO
-- (1) Novos status: arquivada, restaurada.
-- (2) Separação de datas (missão item 04):
--     starts_at/ends_at ........ vigência ORIGINAL da campanha (imutável pela restauração)
--     display_starts_at/display_ends_at .. janela de EXIBIÇÃO (Super Admin controla;
--         display_starts_at preenchido => janela de exibição ativa; display_ends_at
--         NULL nessa condição => exibição por prazo indeterminado)
--     registered_at ............ data de REGISTRO no portal (independente da original)
--     republished_at ........... data da última REPUBLICAÇÃO/restauração
-- (3) Nenhuma regra temporal, status ou exigência de vigência impede o Super Admin;
--     a expiração NUNCA apaga arquivos nem impede reativação manual (missão item 07).
--> statement-breakpoint
ALTER TYPE "public"."campaign_status" ADD VALUE IF NOT EXISTS 'arquivada';--> statement-breakpoint
ALTER TYPE "public"."campaign_status" ADD VALUE IF NOT EXISTS 'restaurada';--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "display_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "display_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "registered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "republished_at" timestamp with time zone;--> statement-breakpoint
UPDATE "public"."ad_campaigns" SET "registered_at" = "created_at" WHERE "registered_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaigns_display_idx" ON "public"."ad_campaigns" USING btree ("display_starts_at","display_ends_at");--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."starts_at" IS 'Vigência ORIGINAL da campanha — preservada em restaurações (PRT 007)';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."ends_at" IS 'Fim da vigência ORIGINAL da campanha — preservado em restaurações (PRT 007)';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."display_starts_at" IS 'Início da janela de EXIBIÇÃO (PRT 007). NULL = usa a vigência original';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."display_ends_at" IS 'Fim da janela de EXIBIÇÃO (PRT 007). NULL com display_starts_at preenchido = sem prazo';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."registered_at" IS 'Data de registro no portal — separada da data original (PRT 007)';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."republished_at" IS 'Data da última republicação/restauração manual (PRT 007)';

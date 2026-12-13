-- PRT 009 — AUTONOMIA EDITORIAL, PUBLICITÁRIA E GESTÃO DO ACERVO
-- (1) Ciclo editorial estendido (FASE C.2): republicada, restaurada, pausada, encerrada.
--     "histórica" é CLASSIFICAÇÃO derivada (data original antiga), não estado armazenado
--     — situação editorial, classificação histórica e visibilidade permanecem separadas.
-- (2) Datas independentes para conteúdo (FASE C.1): republished_at (republicação),
--     display_starts_at/display_ends_at (janela de exibição — fim NULL com início
--     preenchido = sem prazo), archived_at, restored_at. published_at (data original
--     da publicação) NUNCA é sobrescrita automaticamente por republicação.
-- (3) Publicidade (FASE B): gallery_visible (controle independente de visibilidade na
--     galeria /campanhas — FASE B.3) e is_pinned (fixação em posição — FASE B.1).
--> statement-breakpoint
ALTER TYPE "public"."article_status" ADD VALUE IF NOT EXISTS 'republicada';--> statement-breakpoint
ALTER TYPE "public"."article_status" ADD VALUE IF NOT EXISTS 'restaurada';--> statement-breakpoint
ALTER TYPE "public"."article_status" ADD VALUE IF NOT EXISTS 'pausada';--> statement-breakpoint
ALTER TYPE "public"."article_status" ADD VALUE IF NOT EXISTS 'encerrada';--> statement-breakpoint
ALTER TABLE "public"."articles" ADD COLUMN IF NOT EXISTS "republished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."articles" ADD COLUMN IF NOT EXISTS "display_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."articles" ADD COLUMN IF NOT EXISTS "display_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."articles" ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public"."articles" ADD COLUMN IF NOT EXISTS "restored_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "articles_display_idx" ON "public"."articles" USING btree ("status","display_starts_at","display_ends_at");--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "gallery_visible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."ad_campaigns" ADD COLUMN IF NOT EXISTS "is_pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "public"."ad_campaigns" SET "gallery_visible" = true WHERE "status" = 'encerrada';--> statement-breakpoint
COMMENT ON COLUMN "public"."articles"."published_at" IS 'Data ORIGINAL da publicação no portal — preservada em republicações (PRT 009)';--> statement-breakpoint
COMMENT ON COLUMN "public"."articles"."republished_at" IS 'Data da última republicação (PRT 009) — separada da data original';--> statement-breakpoint
COMMENT ON COLUMN "public"."articles"."display_starts_at" IS 'Início da janela de exibição do conteúdo (PRT 009). NULL = sem janela própria';--> statement-breakpoint
COMMENT ON COLUMN "public"."articles"."display_ends_at" IS 'Fim da janela de exibição (PRT 009). NULL com início preenchido = sem prazo';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."gallery_visible" IS 'Visibilidade na galeria pública /campanhas (PRT 009 B.3) — controle independente do status';--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_campaigns"."is_pinned" IS 'Fixação em posição (PRT 009 B.1) — campanha fixada vence a rotação nos slots vinculados';

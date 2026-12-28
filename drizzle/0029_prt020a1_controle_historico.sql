-- PRT 020 ADENDO 001 — CENTRAL DE CONTROLE E MEMÓRIA PUBLICITÁRIA.
-- Controles de exibição por escopo (comercial × histórico INDEPENDENTES),
-- modos configuráveis para campanhas históricas (preferencial: original
-- do período) e visualizações históricas SEPARADAS das impressões
-- comerciais atuais. ADITIVA e REVERSÍVEL. Sem efeito por padrão:
-- ausência de controle = comportamento atual preservado.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_display_controls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"target_key" text NOT NULL,
	"kind" text DEFAULT 'comercial' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_to" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_display_controls_scope_target_kind_unique" UNIQUE("scope","target_key","kind")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_display_controls"."scope" IS 'global|pagina|campanha|espaco|dispositivo|municipio|miniportal';--> statement-breakpoint
COMMENT ON COLUMN "ad_display_controls"."kind" IS 'comercial|historico — controles independentes exigidos pelo adendo';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_campaign_history_modes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"mode" text DEFAULT 'original' NOT NULL,
	"configured_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_campaign_history_modes_campaign_unique" UNIQUE("campaign_id")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_campaign_history_modes"."mode" IS 'original|atual|nenhuma — comportamento preferencial: original do período';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_history_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"slot_number" integer,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dedup_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_history_views_dedup_unique" UNIQUE("dedup_key")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_history_views_campaign_period_idx" ON "ad_history_views" USING btree ("campaign_id","year","month");--> statement-breakpoint
COMMENT ON COLUMN "ad_history_views"."dedup_key" IS 'NULL para contagens agregadas sem dedup; chave para dedup por visitante/janela';

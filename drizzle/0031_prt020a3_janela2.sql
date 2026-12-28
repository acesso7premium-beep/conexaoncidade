-- PRT 020 ADENDO 003 (JANELA 2) — CENTRAL DE PUBLICIDADE, PI E RELATÓRIOS.
-- Pedidos de inserção (PI como STRING, preservando ponto/zeros), canais
-- e snapshots congelados, evidências classificadas por origem, fiscais
-- com conferência documental, rascunhos de relatórios e jobs duráveis.
-- ADITIVA e REVERSÍVEL. Nenhuma emissão fiscal, cobrança ou envio real:
-- tudo nasce rascunho e exige revisão humana + gates.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "insertion_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pi_number" text NOT NULL,
	"revision" text,
	"contract_ref" text,
	"campaign_name" text NOT NULL,
	"advertiser_name" text,
	"agency_name" text,
	"vehicle_name" text,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"competencia" text,
	"due_date" timestamp with time zone,
	"gross_cents" integer,
	"commission_cents" integer,
	"net_contract_cents" integer,
	"observations" text,
	"doc_sha256" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "insertion_orders"."pi_number" IS 'STRING — preserva ponto/zeros (ex.: 269.17)';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "insertion_orders_pi_idx" ON "insertion_orders" USING btree ("pi_number","revision");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"link" text,
	"metric_name" text,
	"metric_unit" text,
	"source" text,
	"ref_date" date,
	"collected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"observations" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "channels"."kind" IS 'instagram|facebook|whatsapp|x|youtube|tiktok|telegram|newsletter|portal|outro';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "channel_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"channel_id" uuid NOT NULL,
	"metric_value" text NOT NULL,
	"metric_unit" text,
	"source" text,
	"ref_date" date,
	"collected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"frozen" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "channel_snapshots"."frozen" IS 'aprovado = congelado; relatórios antigos NUNCA são sobrescritos';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "evidence_captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"pi_id" uuid,
	"slot_number" integer,
	"kind" text NOT NULL,
	"declared_at" timestamp with time zone,
	"collected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"url" text,
	"device" text,
	"viewport" text,
	"file_sha256" text,
	"checksum_alg" text DEFAULT 'sha256' NOT NULL,
	"classification" text,
	"observations" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "evidence_captures"."kind" IS 'CONTEMPORANEA_AUTOMATICA|MANUAL_DECLARADA|LEGADO_IMPORTADO|RECONSTRUCAO|FORA_DA_VIGENCIA|PENDENTE|AUSENTE|REJEITADA';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fiscal_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pi_id" uuid,
	"number" text NOT NULL,
	"competencia" text,
	"issued_at" timestamp with time zone,
	"provider_name" text,
	"taker_name" text,
	"description" text,
	"gross_cents" integer,
	"net_fiscal_cents" integer,
	"commission_cents" integer,
	"doc_sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "fiscal_documents"."doc_sha256" IS 'original oficial imutável — nunca alterado pelo sistema';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "documentary_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pi_id" uuid,
	"code" text NOT NULL,
	"severity" text DEFAULT 'media' NOT NULL,
	"detail" jsonb,
	"status" text DEFAULT 'pendente' NOT NULL,
	"responsible" text,
	"due_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "documentary_checks"."code" IS 'REF-01..REF-04 e novas divergências — dados originais sempre preservados';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"pi_id" uuid,
	"kind" text NOT NULL,
	"mode" text DEFAULT 'manual' NOT NULL,
	"title" text,
	"data" jsonb NOT NULL,
	"frozen" boolean DEFAULT false NOT NULL,
	"frozen_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "report_drafts"."kind" IS 'comprovante|analytics|desempenho|dossie';--> statement-breakpoint
COMMENT ON COLUMN "report_drafts"."frozen" IS 'congelado após aprovação; revisões criam NOVA versão';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"progress" integer DEFAULT 0,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"lease_until" timestamp with time zone,
	"dead_letter" boolean DEFAULT false NOT NULL,
	"payload" jsonb,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "jobs"."status" IS 'pendente|executando|concluido|falhou|cancelado|dead_letter';

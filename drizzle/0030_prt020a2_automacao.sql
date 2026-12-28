-- PRT 020 ADENDO 002 — CENTRAL PUBLICITÁRIA INTELIGENTE E AUTOMAÇÃO.
-- Modos de gerenciamento (MANUAL/ASSISTIDO/AUTOMATICO), permissões
-- PERMANENTES por operação do agente (padrão = aprovação humana),
-- lotes de importação e log imutável de operações do agente.
-- ADITIVA e REVERSÍVEL. Nenhuma operação automática acontece sem
-- política configurada: o padrão de TODAS as operações é revisão humana.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_campaign_automation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"mode" text DEFAULT 'manual' NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_campaign_automation_campaign_unique" UNIQUE("campaign_id")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_campaign_automation"."mode" IS 'manual|assistido|automatico — padrão manual (nenhuma automação implícita)';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_agent_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation" text NOT NULL,
	"policy" text DEFAULT 'aprovacao_humana' NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_agent_permissions_operation_unique" UNIQUE("operation")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_agent_permissions"."policy" IS 'automatico|aprovacao_humana — padrão SEMPRE aprovação humana';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_import_lotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'recebido' NOT NULL,
	"files" jsonb NOT NULL,
	"report" jsonb,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "ad_import_lotes"."status" IS 'recebido|analisando|revisao|processado|erro';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_agent_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lote_id" uuid,
	"operation" text NOT NULL,
	"decision" text NOT NULL,
	"detail" jsonb,
	"status" text DEFAULT 'registrado' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "ad_agent_operations"."decision" IS 'automatico|revisao_humana|bloqueado — log imutável de TODAS as operações do agente';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_agent_operations_lote_idx" ON "ad_agent_operations" USING btree ("lote_id");

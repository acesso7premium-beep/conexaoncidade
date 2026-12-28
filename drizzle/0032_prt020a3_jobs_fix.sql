-- PRT 020 ADENDO 003 — CORREÇÃO ADITIVA DA 0031: a tabela "jobs" já
-- existia em produção (schema editorial — colisão detectada na
-- aplicação). A 0031 criou 7 tabelas e PULOU "jobs" (IF NOT EXISTS).
-- Esta migração cria a tabela de jobs do adendo com nome próprio.
-- A 0031 NÃO é reescrita (regra: migração executada é imutável).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_processing_jobs" (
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
COMMENT ON COLUMN "ad_processing_jobs"."status" IS 'pendente|executando|concluido|falhou|cancelado|dead_letter';

-- PRT 020 ADENDO 004 — EXECUÇÃO SUPERVISIONADA: APROVAÇÕES DE OPERAÇÃO.
-- Política humana vigente: NADA automático. Toda operação executável
-- exige aprovação explícita (hash, escopo, ambiente, validade, revogação).
-- Aprovação precede a execução; lotes não autorizam ações futuras.
-- ADITIVA e REVERSÍVEL. Flag de produção permanece OFF até aprovação.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_operation_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid,
	"operation" text NOT NULL,
	"status" text DEFAULT 'PROPOSTA' NOT NULL,
	"artifact_hash" text,
	"scope" jsonb,
	"environment" text DEFAULT 'dev' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "ad_operation_approvals"."status" IS 'PROPOSTA|AGUARDANDO_APROVACAO|APROVADA|REJEITADA|EXPIRADA|REVOGADA';--> statement-breakpoint
COMMENT ON COLUMN "ad_operation_approvals"."artifact_hash" IS 'hash do artefato aprovado — alteração exige NOVA aprovação';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_operation_approvals_job_idx" ON "ad_operation_approvals" USING btree ("job_id","status");

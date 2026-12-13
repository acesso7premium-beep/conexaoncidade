-- PRT 012 — IndexNow automatizado (FASE F) + leads do piloto Volta às Aulas.
-- (1) indexnow_submissions: fila/histórico de submissões — idempotência por
--     URL+revisão; retry com backoff; resposta real do endpoint registrada.
-- (2) leads: solicitações de orçamento/parceria do piloto (LGPD: mínimo de
--     dados, consentimento registrado, sem dados sensíveis).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "indexnow_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"revision" text NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"response_body" text,
	"http_status" integer,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "indexnow_submissions_url_revision_unique" UNIQUE("url","revision")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" text NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"contact" text,
	"message" text,
	"consent" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'novo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "indexnow_status_idx" ON "indexnow_submissions" USING btree ("status","next_retry_at");--> statement-breakpoint
COMMENT ON COLUMN "indexnow_submissions"."revision" IS 'Identificador de revisão da URL (idempotência de submissão)';--> statement-breakpoint
COMMENT ON COLUMN "leads"."contact" IS 'Contato comercial (e-mail/telefone) — consentimento LGPD obrigatório; nunca sensível';

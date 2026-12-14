-- PRT 019 — CENTRAL COMERCIAL (FASE B): preços versionados, reservas e
-- propostas. Design G1: tabelas vazias por padrão — sem preço = "Sob
-- consulta" (nunca R$ 0); reservas começam SOLICITADA (confirmação
-- humana obrigatória — P18-DP02); sem efeito sobre a veiculação até
-- CONFIRMADA por operador autorizado.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_slot_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid NOT NULL,
	"territory_slug" text,
	"period_days" integer DEFAULT 30 NOT NULL,
	"price_cents" integer,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_to" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_slot_prices_lookup_idx" ON "ad_slot_prices" USING btree ("slot_id","territory_slug","valid_from");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid NOT NULL,
	"territory_slug" text,
	"org_name" text,
	"contact" text,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'SOLICITADA' NOT NULL,
	"hold_expires_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"reason" text,
	"confirmed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_reservations_idempotency_unique" UNIQUE("idempotency_key")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_reservations_slot_period_idx" ON "ad_reservations" USING btree ("slot_id","period_start","period_end");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" text NOT NULL,
	"items" jsonb NOT NULL,
	"total_cents" integer,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"valid_until" timestamp with time zone,
	"idempotency_key" text,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_proposals_idempotency_unique" UNIQUE("idempotency_key")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_slot_prices"."price_cents" IS 'Centavos BRL; NULL = SOB CONSULTA (nunca R$ 0 inventado)';--> statement-breakpoint
COMMENT ON COLUMN "ad_reservations"."status" IS 'SOLICITADA|EM_ANALISE|HOLD|CONFIRMADA|REJEITADA|CANCELADA|EXPIRADA — confirmação humana obrigatória';

-- PRT 020 — RESILIÊNCIA COMERCIAL (C02/C03/C04/C05): configuração de
-- capacidade/exclusividade/HOLD por slot, pacotes comerciais e vínculo
-- lead→proposta. ADITIVA e REVERSÍVEL (rollback incluído). Design G3:
-- tudo desativado por padrão (active=false, capacidade NULL = sem limite
-- configurado, HOLD-TTL NULL = usar padrão do sistema) — nenhum valor de
-- negócio escolhido pelo agente. Sem efeito sobre a veiculação.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_slot_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid NOT NULL,
	"capacity" integer,
	"exclusivity" boolean DEFAULT false NOT NULL,
	"hold_ttl_minutes" integer,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_slot_configs_slot_unique" UNIQUE("slot_id")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_slot_configs"."capacity" IS 'NULL = sem limite configurado (indisponível); nunca 0 inventado';--> statement-breakpoint
COMMENT ON COLUMN "ad_slot_configs"."hold_ttl_minutes" IS 'NULL = usa padrão do sistema; parametrizável apenas por operador autorizado';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"items" jsonb NOT NULL,
	"discount_cents" integer,
	"active" boolean DEFAULT false NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_to" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_packages_code_unique" UNIQUE("code")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_packages"."items" IS 'snapshot jsonb de {slotCode, slotNumber, periodDays} — congelado na proposta';--> statement-breakpoint
COMMENT ON COLUMN "ad_packages"."active" IS 'false até aprovação de política comercial (G3) — nunca ativar por padrão';--> statement-breakpoint
ALTER TABLE "ad_proposals" ADD COLUMN IF NOT EXISTS "lead_id" uuid;

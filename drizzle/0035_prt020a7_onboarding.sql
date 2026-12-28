-- PRT 020 ADENDO 007 — D01: ONBOARDING CONEXÃO ID (G3).
-- Vínculo pessoa↔anunciante com convite opaco de uso único, expiração,
-- aprovação humana, revogação e auditoria. NENHUMA autoelevação;
-- identidade reutilizada (sem senha paralela). ADITIVA e REVERSÍVEL.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "advertiser_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"advertiser_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'leitor' NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"invite_token" text,
	"invite_expires_at" timestamp with time zone,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "advertiser_memberships_token_unique" UNIQUE("invite_token"),
	CONSTRAINT "advertiser_memberships_adv_user_unique" UNIQUE("advertiser_id","user_id")
);--> statement-breakpoint
COMMENT ON COLUMN "advertiser_memberships"."role" IS 'proprietario|gestor|editor|leitor — sem autoelevação';--> statement-breakpoint
COMMENT ON COLUMN "advertiser_memberships"."status" IS 'pendente|ativa|rejeitada|revogada|expirada — aprovação humana obrigatória';--> statement-breakpoint
COMMENT ON COLUMN "advertiser_memberships"."invite_token" IS 'opaco, uso único, com expiração — replay bloqueado';

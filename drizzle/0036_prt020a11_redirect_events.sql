-- PRT 020 ADENDO 011 — D06 (contingência autorizada): eventos de
-- redirecionamento rastreável. MÍNIMO, SEM PII (sem IP bruto, sem
-- cookie individual); classes segregadas (normal/teste/bot/preview).
-- ADITIVA e REVERSÍVEL. VEJAI continua preferencial.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "redirect_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"class" text DEFAULT 'normal' NOT NULL,
	"peca" text,
	"slot" integer,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
COMMENT ON COLUMN "redirect_events"."class" IS 'normal|teste|bot|preview — cliques qualificados = normal; nada de PII';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "redirect_events_slug_idx" ON "redirect_events" USING btree ("slug","occurred_at");

CREATE TYPE "public"."offer_status" AS ENUM('rascunho', 'ativo', 'expirado', 'reprovado');--> statement-breakpoint
CREATE TABLE "offer_price_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"price" numeric NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid,
	"tenant_id" uuid NOT NULL,
	"owner_user_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"price_original" numeric,
	"price_offer" numeric NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"discount_percent" integer DEFAULT 0 NOT NULL,
	"category" text,
	"url" text NOT NULL,
	"affiliate_program" text,
	"status" "offer_status" DEFAULT 'rascunho' NOT NULL,
	"valid_until" timestamp with time zone,
	"score" integer,
	"score_reasons" jsonb,
	"score_computed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "activated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "offer_price_log" ADD CONSTRAINT "offer_price_log_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "offer_price_log_offer_idx" ON "offer_price_log" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "offers_site_idx" ON "offers" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "offers_tenant_idx" ON "offers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "offers_status_idx" ON "offers" USING btree ("status");
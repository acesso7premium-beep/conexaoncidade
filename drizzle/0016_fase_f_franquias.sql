CREATE TYPE "public"."contract_status" AS ENUM('rascunho', 'proposta', 'assinado', 'ativo', 'suspenso', 'encerrado');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('reservado', 'liberado', 'expirado');--> statement-breakpoint
CREATE TABLE "franchise_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" "contract_status" DEFAULT 'rascunho' NOT NULL,
	"mensalidade_cents" integer NOT NULL,
	"royalty_percent" numeric NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"goals" jsonb,
	"cof_version" text,
	"signed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "franchise_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"mensalidade_cents" integer NOT NULL,
	"royalty_percent" numeric NOT NULL,
	"modules" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "territory_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"territory_id" uuid NOT NULL,
	"tenant_id" uuid,
	"requested_by_user_id" uuid,
	"status" "reservation_status" DEFAULT 'reservado' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "franchise_contracts" ADD CONSTRAINT "franchise_contracts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "franchise_contracts" ADD CONSTRAINT "franchise_contracts_plan_id_franchise_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."franchise_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "territory_reservations" ADD CONSTRAINT "territory_reservations_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "territory_reservations" ADD CONSTRAINT "territory_reservations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "territory_reservations" ADD CONSTRAINT "territory_reservations_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "franchise_contracts_tenant_idx" ON "franchise_contracts" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "franchise_plans_key_idx" ON "franchise_plans" USING btree ("key");--> statement-breakpoint
CREATE INDEX "territory_reservations_territory_idx" ON "territory_reservations" USING btree ("territory_id");
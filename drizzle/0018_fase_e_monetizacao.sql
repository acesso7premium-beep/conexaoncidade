CREATE TYPE "public"."affiliate_opportunity_status" AS ENUM('ativa', 'pausada', 'encerrada');--> statement-breakpoint
CREATE TYPE "public"."agency_status" AS ENUM('pendente_verificacao', 'ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."attribution_kind" AS ENUM('participante', 'plataforma');--> statement-breakpoint
CREATE TYPE "public"."gamification_event_type" AS ENUM('compartilhamento', 'convite');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('ativa', 'cancelada', 'vencida');--> statement-breakpoint
CREATE TABLE "affiliate_attributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"kind" "attribution_kind" NOT NULL,
	"participant_user_id" uuid,
	"round" text NOT NULL,
	"consent_given" boolean DEFAULT true NOT NULL,
	"dedupe_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "affiliate_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program" text NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"category" text,
	"status" "affiliate_opportunity_status" DEFAULT 'ativa' NOT NULL,
	"weight" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"tenant_id" uuid,
	"cnpj" text,
	"status" "agency_status" DEFAULT 'pendente_verificacao' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "gamification_event_type" NOT NULL,
	"target_id" text,
	"points" integer DEFAULT 1 NOT NULL,
	"valid" boolean DEFAULT true NOT NULL,
	"invalid_reason" text,
	"dedupe_key" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_goals" (
	"key" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"target" integer NOT NULL,
	"period" text NOT NULL,
	"bonus_points" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_scores" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participant_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" "subscription_status" DEFAULT 'ativa' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"price_cents" integer NOT NULL,
	"period_days" integer NOT NULL,
	"features" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "tenant_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_orders" ADD COLUMN "tenant_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_orders" ADD COLUMN "agency_id" uuid;--> statement-breakpoint
ALTER TABLE "affiliate_attributions" ADD CONSTRAINT "affiliate_attributions_opportunity_id_affiliate_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."affiliate_opportunities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_attributions" ADD CONSTRAINT "affiliate_attributions_participant_user_id_users_id_fk" FOREIGN KEY ("participant_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agencies" ADD CONSTRAINT "agencies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_events" ADD CONSTRAINT "gamification_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_scores" ADD CONSTRAINT "gamification_scores_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_subscriptions" ADD CONSTRAINT "participant_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_subscriptions" ADD CONSTRAINT "participant_subscriptions_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "affiliate_attribution_dedupe_idx" ON "affiliate_attributions" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "affiliate_attribution_opp_idx" ON "affiliate_attributions" USING btree ("opportunity_id");--> statement-breakpoint
CREATE INDEX "affiliate_attribution_participant_idx" ON "affiliate_attributions" USING btree ("participant_user_id");--> statement-breakpoint
CREATE INDEX "affiliate_opp_status_idx" ON "affiliate_opportunities" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "agencies_slug_idx" ON "agencies" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "agencies_tenant_idx" ON "agencies" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_dedupe_idx" ON "gamification_events" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "gamification_user_idx" ON "gamification_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "gamification_occurred_idx" ON "gamification_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "participant_subs_user_idx" ON "participant_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_plans_key_idx" ON "subscription_plans" USING btree ("key");
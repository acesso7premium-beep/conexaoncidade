CREATE TYPE "public"."institution_kind" AS ENUM('prefeitura', 'secretaria_municipal', 'orgao_publico', 'assessoria', 'empresa', 'entidade', 'organizacao');--> statement-breakpoint
CREATE TYPE "public"."publisher_status" AS ENUM('rascunho', 'pendente_verificacao', 'em_analise', 'habilitado', 'ativo', 'suspenso', 'inativo');--> statement-breakpoint
CREATE TYPE "public"."attempt_status" AS ENUM('sucesso', 'falha_temporaria', 'falha_permanente', 'dead_letter');--> statement-breakpoint
CREATE TYPE "public"."channel_kind" AS ENUM('painel', 'email', 'whatsapp', 'rss', 'api', 'webhook');--> statement-breakpoint
CREATE TYPE "public"."clipping_status" AS ENUM('distribuido', 'recebido', 'visualizado', 'em_analise', 'aceito', 'publicado', 'publicacao_pendente_verificacao', 'corrigido', 'removido', 'recusado');--> statement-breakpoint
CREATE TYPE "public"."confirmation_source" AS ENUM('manual', 'webhook', 'rss', 'api', 'url_registrada');--> statement-breakpoint
CREATE TYPE "public"."credential_kind" AS ENUM('instituicao', 'evento', 'municipio', 'veiculo');--> statement-breakpoint
CREATE TYPE "public"."credential_status" AS ENUM('solicitado', 'aprovado', 'suspenso', 'revogado');--> statement-breakpoint
CREATE TYPE "public"."decision_kind" AS ENUM('recebido', 'visualizado', 'em_analise', 'aceito', 'publicado', 'recusado', 'arquivado');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('pendente', 'entregue', 'falha', 'cancelado', 'revogado');--> statement-breakpoint
CREATE TYPE "public"."integration_kind" AS ENUM('rss', 'atom', 'api', 'webhook', 'wordpress', 'feed_json');--> statement-breakpoint
CREATE TYPE "public"."integration_status" AS ENUM('pendente_verificacao', 'ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('foto', 'video', 'audio', 'pdf', 'documento', 'logo', 'material');--> statement-breakpoint
CREATE TYPE "public"."media_visibility" AS ENUM('privado', 'institucional', 'rede');--> statement-breakpoint
CREATE TYPE "public"."promotion_event_kind" AS ENUM('impression', 'click');--> statement-breakpoint
CREATE TYPE "public"."promotion_kind" AS ENUM('noticia', 'portal', 'editoria', 'newsletter', 'patrocinada');--> statement-breakpoint
CREATE TYPE "public"."promotion_status" AS ENUM('programada', 'ativa', 'pausada', 'encerrada');--> statement-breakpoint
CREATE TYPE "public"."recipient_kind" AS ENUM('jornalista', 'veiculo', 'portal', 'miniportal', 'rede_tematica');--> statement-breakpoint
CREATE TYPE "public"."release_status" AS ENUM('rascunho', 'em_revisao', 'aprovado', 'agendado', 'embargado', 'distribuido', 'corrigido', 'revogado');--> statement-breakpoint
CREATE TYPE "public"."thematic_status" AS ENUM('configurado', 'ativo', 'suspenso');--> statement-breakpoint
CREATE TABLE "clipping_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"department_id" uuid,
	"publisher_id" uuid,
	"journalist_id" uuid,
	"title" text,
	"url" text,
	"published_at" timestamp with time zone,
	"identified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"evidence" jsonb,
	"source" "confirmation_source" DEFAULT 'manual' NOT NULL,
	"status" "clipping_status" DEFAULT 'publicado' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" uuid NOT NULL,
	"attempt" integer NOT NULL,
	"status" "attempt_status" NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "editorial_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_id" uuid NOT NULL,
	"article_id" uuid,
	"journalist_id" uuid NOT NULL,
	"publisher_id" uuid NOT NULL,
	"decision" "decision_kind" NOT NULL,
	"published_url" text,
	"notes" text,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journalist_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journalist_id" uuid NOT NULL,
	"kind" "credential_kind" NOT NULL,
	"ref_id" uuid NOT NULL,
	"finalidade" text,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"status" "credential_status" DEFAULT 'solicitado' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" uuid
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution_id" uuid NOT NULL,
	"kind" "media_kind" NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"rights" text,
	"credits" text,
	"author" text,
	"visibility" "media_visibility" DEFAULT 'privado' NOT NULL,
	"available_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_promotions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "promotion_kind" NOT NULL,
	"article_id" uuid,
	"publisher_id" uuid,
	"tenant_id" uuid,
	"status" "promotion_status" DEFAULT 'programada' NOT NULL,
	"weight" integer DEFAULT 100 NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"publisher_id" uuid NOT NULL,
	"kind" "integration_kind" NOT NULL,
	"endpoint" text,
	"webhook_secret_hash" text,
	"status" "integration_status" DEFAULT 'pendente_verificacao' NOT NULL,
	"config" jsonb,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "press_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution_id" uuid NOT NULL,
	"department_id" uuid,
	"author_user_id" uuid,
	"approver_user_id" uuid,
	"territory_id" uuid,
	"title" text NOT NULL,
	"subtitle" text,
	"body_original" text NOT NULL,
	"status" "release_status" DEFAULT 'rascunho' NOT NULL,
	"embargo_until" timestamp with time zone,
	"scheduled_at" timestamp with time zone,
	"publish_at" timestamp with time zone,
	"categories" jsonb,
	"tags" jsonb,
	"credits" text,
	"rights" text,
	"source" text,
	"contacts" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"distributed_at" timestamp with time zone,
	"current_version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promotion_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"promotion_id" uuid NOT NULL,
	"kind" "promotion_event_kind" NOT NULL,
	"tenant_id" uuid,
	"target_url" text,
	"valid" boolean DEFAULT true NOT NULL,
	"invalid_reason" text,
	"dedupe_key" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "release_assets" (
	"release_id" uuid NOT NULL,
	"media_asset_id" uuid NOT NULL,
	"kind" text DEFAULT 'anexo' NOT NULL,
	CONSTRAINT "release_assets_release_id_media_asset_id_pk" PRIMARY KEY("release_id","media_asset_id")
);
--> statement-breakpoint
CREATE TABLE "release_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_id" uuid NOT NULL,
	"recipient_kind" "recipient_kind" NOT NULL,
	"recipient_id" uuid NOT NULL,
	"channel" "channel_kind" DEFAULT 'painel' NOT NULL,
	"status" "delivery_status" DEFAULT 'pendente' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "release_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"body" text NOT NULL,
	"change_note" text,
	"author_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "thematic_editions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"network_id" uuid NOT NULL,
	"territory_id" uuid NOT NULL,
	"status" "thematic_status" DEFAULT 'configurado' NOT NULL,
	"content_config" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "thematic_networks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"categories" jsonb,
	"description" text,
	"status" "thematic_status" DEFAULT 'configurado' NOT NULL,
	"config" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "publishers" ALTER COLUMN "status" SET DEFAULT 'ativo'::"public"."publisher_status";--> statement-breakpoint
ALTER TABLE "publishers" ALTER COLUMN "status" SET DATA TYPE "public"."publisher_status" USING "status"::"public"."publisher_status";--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "cnpj" text;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "tipo" "institution_kind";--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "area_atuacao" text;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "contacts" jsonb;--> statement-breakpoint
ALTER TABLE "journalists" ADD COLUMN "specialties" jsonb;--> statement-breakpoint
ALTER TABLE "journalists" ADD COLUMN "editorias" jsonb;--> statement-breakpoint
ALTER TABLE "journalists" ADD COLUMN "coverage" jsonb;--> statement-breakpoint
ALTER TABLE "publishers" ADD COLUMN "logo_url" text;--> statement-breakpoint
ALTER TABLE "publishers" ADD COLUMN "editorias" jsonb;--> statement-breakpoint
ALTER TABLE "publishers" ADD COLUMN "settings" jsonb;--> statement-breakpoint
ALTER TABLE "clipping_records" ADD CONSTRAINT "clipping_records_release_id_press_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."press_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clipping_records" ADD CONSTRAINT "clipping_records_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clipping_records" ADD CONSTRAINT "clipping_records_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clipping_records" ADD CONSTRAINT "clipping_records_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clipping_records" ADD CONSTRAINT "clipping_records_journalist_id_journalists_id_fk" FOREIGN KEY ("journalist_id") REFERENCES "public"."journalists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "delivery_attempts_recipient_id_release_recipients_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."release_recipients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_decisions" ADD CONSTRAINT "editorial_decisions_release_id_press_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."press_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_decisions" ADD CONSTRAINT "editorial_decisions_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_decisions" ADD CONSTRAINT "editorial_decisions_journalist_id_journalists_id_fk" FOREIGN KEY ("journalist_id") REFERENCES "public"."journalists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_decisions" ADD CONSTRAINT "editorial_decisions_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journalist_credentials" ADD CONSTRAINT "journalist_credentials_journalist_id_journalists_id_fk" FOREIGN KEY ("journalist_id") REFERENCES "public"."journalists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journalist_credentials" ADD CONSTRAINT "journalist_credentials_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_promotions" ADD CONSTRAINT "news_promotions_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_promotions" ADD CONSTRAINT "news_promotions_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_promotions" ADD CONSTRAINT "news_promotions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_integrations" ADD CONSTRAINT "partner_integrations_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "press_releases" ADD CONSTRAINT "press_releases_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "press_releases" ADD CONSTRAINT "press_releases_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "press_releases" ADD CONSTRAINT "press_releases_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "press_releases" ADD CONSTRAINT "press_releases_approver_user_id_users_id_fk" FOREIGN KEY ("approver_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "press_releases" ADD CONSTRAINT "press_releases_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_events" ADD CONSTRAINT "promotion_events_promotion_id_news_promotions_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."news_promotions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_events" ADD CONSTRAINT "promotion_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_assets" ADD CONSTRAINT "release_assets_release_id_press_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."press_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_assets" ADD CONSTRAINT "release_assets_media_asset_id_media_assets_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_recipients" ADD CONSTRAINT "release_recipients_release_id_press_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."press_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_versions" ADD CONSTRAINT "release_versions_release_id_press_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."press_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_versions" ADD CONSTRAINT "release_versions_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thematic_editions" ADD CONSTRAINT "thematic_editions_network_id_thematic_networks_id_fk" FOREIGN KEY ("network_id") REFERENCES "public"."thematic_networks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thematic_editions" ADD CONSTRAINT "thematic_editions_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clipping_release_idx" ON "clipping_records" USING btree ("release_id");--> statement-breakpoint
CREATE INDEX "clipping_institution_idx" ON "clipping_records" USING btree ("institution_id");--> statement-breakpoint
CREATE INDEX "clipping_publisher_idx" ON "clipping_records" USING btree ("publisher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_attempts_recipient_attempt_idx" ON "delivery_attempts" USING btree ("recipient_id","attempt");--> statement-breakpoint
CREATE INDEX "editorial_decisions_release_idx" ON "editorial_decisions" USING btree ("release_id");--> statement-breakpoint
CREATE INDEX "editorial_decisions_journalist_idx" ON "editorial_decisions" USING btree ("journalist_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journalist_credentials_scope_idx" ON "journalist_credentials" USING btree ("journalist_id","kind","ref_id");--> statement-breakpoint
CREATE INDEX "journalist_credentials_kind_ref_idx" ON "journalist_credentials" USING btree ("kind","ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_assets_sha256_idx" ON "media_assets" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "media_assets_institution_idx" ON "media_assets" USING btree ("institution_id");--> statement-breakpoint
CREATE INDEX "news_promotions_article_idx" ON "news_promotions" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "news_promotions_publisher_idx" ON "news_promotions" USING btree ("publisher_id");--> statement-breakpoint
CREATE INDEX "news_promotions_status_idx" ON "news_promotions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "partner_integrations_publisher_idx" ON "partner_integrations" USING btree ("publisher_id");--> statement-breakpoint
CREATE INDEX "press_releases_institution_idx" ON "press_releases" USING btree ("institution_id");--> statement-breakpoint
CREATE INDEX "press_releases_department_idx" ON "press_releases" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "press_releases_territory_idx" ON "press_releases" USING btree ("territory_id");--> statement-breakpoint
CREATE INDEX "press_releases_status_idx" ON "press_releases" USING btree ("status");--> statement-breakpoint
CREATE INDEX "promotion_events_promotion_idx" ON "promotion_events" USING btree ("promotion_id");--> statement-breakpoint
CREATE UNIQUE INDEX "promotion_events_dedupe_idx" ON "promotion_events" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "promotion_events_occurred_idx" ON "promotion_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "release_recipients_unique_idx" ON "release_recipients" USING btree ("release_id","recipient_kind","recipient_id","channel");--> statement-breakpoint
CREATE INDEX "release_recipients_recipient_idx" ON "release_recipients" USING btree ("recipient_kind","recipient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "release_versions_release_version_idx" ON "release_versions" USING btree ("release_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "thematic_editions_network_territory_idx" ON "thematic_editions" USING btree ("network_id","territory_id");--> statement-breakpoint
CREATE UNIQUE INDEX "thematic_networks_key_idx" ON "thematic_networks" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "thematic_networks_slug_idx" ON "thematic_networks" USING btree ("slug");
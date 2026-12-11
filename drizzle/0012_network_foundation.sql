CREATE TYPE "public"."domain_kind" AS ENUM('proprio', 'subdominio', 'parceiro', 'regional', 'tematico', 'miniportal', 'franqueado');--> statement-breakpoint
CREATE TYPE "public"."domain_status" AS ENUM('pendente_verificacao', 'verificado', 'ativo', 'suspenso', 'expirado');--> statement-breakpoint
CREATE TYPE "public"."institution_status" AS ENUM('pendente_verificacao', 'verificado', 'ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."journalist_status" AS ENUM('pendente_verificacao', 'verificado', 'ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."publisher_kind" AS ENUM('proprio', 'franqueado', 'parceiro', 'hospedado', 'migrado', 'miniportal', 'especializado');--> statement-breakpoint
CREATE TYPE "public"."relation_status" AS ENUM('ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."scope_level" AS ENUM('nacional', 'estadual', 'regional', 'municipal', 'distrital', 'bairro');--> statement-breakpoint
CREATE TYPE "public"."site_kind" AS ENUM('miniportal', 'achadinhos', 'vejai', 'blog');--> statement-breakpoint
CREATE TYPE "public"."site_status" AS ENUM('rascunho', 'ativo', 'suspenso', 'arquivado');--> statement-breakpoint
CREATE TYPE "public"."tenant_status" AS ENUM('provisao', 'homologacao', 'ativo', 'suspenso', 'encerrado');--> statement-breakpoint
CREATE TYPE "public"."territory_level" AS ENUM('pais', 'estado', 'regiao', 'microrregiao', 'municipio', 'distrito', 'bairro', 'area');--> statement-breakpoint
CREATE TABLE "affiliates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"program" text,
	"status" text DEFAULT 'pendente' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"slogan" text,
	"palette" jsonb,
	"categories" jsonb,
	"description" text,
	"owner_user_id" uuid,
	"site_id" uuid,
	"generated_by" text,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_distributions" (
	"article_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"scope" "scope_level" DEFAULT 'municipal' NOT NULL,
	"exclusivo" boolean DEFAULT true NOT NULL,
	"publicado_em" timestamp with time zone,
	CONSTRAINT "content_distributions_article_id_tenant_id_pk" PRIMARY KEY("article_id","tenant_id")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"host" text NOT NULL,
	"tenant_id" uuid,
	"site_id" uuid,
	"publisher_id" uuid,
	"kind" "domain_kind" DEFAULT 'subdominio' NOT NULL,
	"status" "domain_status" DEFAULT 'pendente_verificacao' NOT NULL,
	"verification_token" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "institution_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution_id" uuid NOT NULL,
	"department_id" uuid,
	"user_id" uuid NOT NULL,
	"role_key" text NOT NULL,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "institutions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"tenant_id" uuid,
	"territory_id" uuid,
	"status" "institution_status" DEFAULT 'pendente_verificacao' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journalist_publishers" (
	"journalist_id" uuid NOT NULL,
	"publisher_id" uuid NOT NULL,
	"role" text DEFAULT 'jornalista' NOT NULL,
	"status" "relation_status" DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journalist_publishers_journalist_id_publisher_id_pk" PRIMARY KEY("journalist_id","publisher_id")
);
--> statement-breakpoint
CREATE TABLE "journalists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"nome_profissional" text NOT NULL,
	"registro" text,
	"bio" text,
	"status" "journalist_status" DEFAULT 'pendente_verificacao' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"actor_role" text,
	"tenant_id" uuid,
	"resource" text NOT NULL,
	"resource_id" text,
	"action" text NOT NULL,
	"delta" jsonb,
	"origin" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_roles" (
	"key" text PRIMARY KEY NOT NULL,
	"level" integer NOT NULL,
	"name" text NOT NULL,
	"description" text
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publishers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"kind" "publisher_kind" DEFAULT 'parceiro' NOT NULL,
	"tenant_id" uuid,
	"external_domain" text,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"publisher_id" uuid,
	"owner_user_id" uuid,
	"kind" "site_kind" NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"public_identity" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "site_status" DEFAULT 'rascunho' NOT NULL,
	"feature_flags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_territories" (
	"tenant_id" uuid NOT NULL,
	"territory_id" uuid NOT NULL,
	"exclusivo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_territories_tenant_id_territory_id_pk" PRIMARY KEY("tenant_id","territory_id")
);
--> statement-breakpoint
CREATE TABLE "tenant_users" (
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_key" text NOT NULL,
	"scope_level" "scope_level" DEFAULT 'municipal' NOT NULL,
	"scope_territory_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_users_tenant_id_user_id_role_key_pk" PRIMARY KEY("tenant_id","user_id","role_key")
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"status" "tenant_status" DEFAULT 'provisao' NOT NULL,
	"territory_id" uuid NOT NULL,
	"domain" text,
	"branding" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"license_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "territories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"ibge_code" text,
	"level" "territory_level" NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_distributions" ADD CONSTRAINT "content_distributions_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_distributions" ADD CONSTRAINT "content_distributions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domains" ADD CONSTRAINT "domains_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domains" ADD CONSTRAINT "domains_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domains" ADD CONSTRAINT "domains_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_members" ADD CONSTRAINT "institution_members_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_members" ADD CONSTRAINT "institution_members_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_members" ADD CONSTRAINT "institution_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_members" ADD CONSTRAINT "institution_members_role_key_network_roles_key_fk" FOREIGN KEY ("role_key") REFERENCES "public"."network_roles"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journalist_publishers" ADD CONSTRAINT "journalist_publishers_journalist_id_journalists_id_fk" FOREIGN KEY ("journalist_id") REFERENCES "public"."journalists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journalist_publishers" ADD CONSTRAINT "journalist_publishers_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journalists" ADD CONSTRAINT "journalists_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_audit_events" ADD CONSTRAINT "network_audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_audit_events" ADD CONSTRAINT "network_audit_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publishers" ADD CONSTRAINT "publishers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_territories" ADD CONSTRAINT "tenant_territories_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_territories" ADD CONSTRAINT "tenant_territories_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_role_key_network_roles_key_fk" FOREIGN KEY ("role_key") REFERENCES "public"."network_roles"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_scope_territory_id_territories_id_fk" FOREIGN KEY ("scope_territory_id") REFERENCES "public"."territories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_territory_id_territories_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "territories" ADD CONSTRAINT "territories_parent_id_territories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."territories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "affiliates_user_program_idx" ON "affiliates" USING btree ("user_id","program");--> statement-breakpoint
CREATE UNIQUE INDEX "brands_slug_idx" ON "brands" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "brands_owner_idx" ON "brands" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "brands_site_idx" ON "brands" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "content_distributions_tenant_idx" ON "content_distributions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_institution_slug_idx" ON "departments" USING btree ("institution_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "domains_host_idx" ON "domains" USING btree ("host");--> statement-breakpoint
CREATE INDEX "domains_tenant_idx" ON "domains" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "domains_site_idx" ON "domains" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "domains_publisher_idx" ON "domains" USING btree ("publisher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "institution_members_unique_idx" ON "institution_members" USING btree ("institution_id","department_id","user_id","role_key");--> statement-breakpoint
CREATE INDEX "institution_members_user_idx" ON "institution_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "institution_members_institution_idx" ON "institution_members" USING btree ("institution_id");--> statement-breakpoint
CREATE INDEX "institution_members_department_idx" ON "institution_members" USING btree ("department_id");--> statement-breakpoint
CREATE UNIQUE INDEX "institutions_slug_idx" ON "institutions" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "institutions_tenant_idx" ON "institutions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "journalist_publishers_publisher_idx" ON "journalist_publishers" USING btree ("publisher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journalists_user_idx" ON "journalists" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_events_tenant_idx" ON "network_audit_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "audit_events_resource_idx" ON "network_audit_events" USING btree ("resource","resource_id");--> statement-breakpoint
CREATE INDEX "audit_events_created_idx" ON "network_audit_events" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "network_roles_level_idx" ON "network_roles" USING btree ("level");--> statement-breakpoint
CREATE UNIQUE INDEX "participants_user_idx" ON "participants" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "publishers_slug_idx" ON "publishers" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "publishers_tenant_idx" ON "publishers" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sites_slug_idx" ON "sites" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "sites_tenant_idx" ON "sites" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "sites_owner_idx" ON "sites" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "tenant_territories_territory_idx" ON "tenant_territories" USING btree ("territory_id");--> statement-breakpoint
CREATE INDEX "tenant_users_user_idx" ON "tenant_users" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tenant_users_scope_idx" ON "tenant_users" USING btree ("scope_territory_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_slug_idx" ON "tenants" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_domain_idx" ON "tenants" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "tenants_territory_idx" ON "tenants" USING btree ("territory_id");--> statement-breakpoint
CREATE UNIQUE INDEX "territories_ibge_idx" ON "territories" USING btree ("ibge_code");--> statement-breakpoint
CREATE UNIQUE INDEX "territories_slug_idx" ON "territories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "territories_parent_idx" ON "territories" USING btree ("parent_id");
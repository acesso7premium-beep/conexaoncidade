CREATE TYPE "public"."import_item_status" AS ENUM('aguardando', 'processando', 'extraida', 'auditada', 'aprovada', 'erro');--> statement-breakpoint
CREATE TYPE "public"."import_job_kind" AS ENUM('url', 'lote', 'json', 'texto');--> statement-breakpoint
CREATE TYPE "public"."publication_mode" AS ENUM('manual', 'supervisionada', 'autoaprovada');--> statement-breakpoint
CREATE TYPE "public"."queue_entry_type" AS ENUM('manual', 'ai_texto', 'url', 'lote', 'json', 'radar');--> statement-breakpoint
CREATE TYPE "public"."queue_status" AS ENUM('nova', 'capturando', 'processando', 'auditando', 'aguardando_revisao', 'bloqueada', 'aprovada', 'autoaprovada', 'agendada', 'publicada', 'erro', 'ignorada');--> statement-breakpoint
CREATE TABLE "article_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid,
	"radar_item_id" uuid,
	"url" text NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" text,
	"original_published_at" timestamp with time zone,
	"html_text" text,
	"content_hash" text,
	"metadata" jsonb,
	"images" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "editorial_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_type" "queue_entry_type" DEFAULT 'manual' NOT NULL,
	"status" "queue_status" DEFAULT 'nova' NOT NULL,
	"source_id" uuid,
	"snapshot_id" uuid,
	"radar_item_id" uuid,
	"article_id" uuid,
	"title" text,
	"url" text,
	"detected_type" text,
	"normalized_input" jsonb,
	"audit_result" jsonb,
	"errors" jsonb,
	"input_hash" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"input" text NOT NULL,
	"status" "import_item_status" DEFAULT 'aguardando' NOT NULL,
	"queue_item_id" uuid,
	"error" text,
	"retries" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "import_job_kind" DEFAULT 'lote' NOT NULL,
	"status" text DEFAULT 'processando' NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"processed" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "publication_mode" "publication_mode" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "domain" text;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "main_url" text;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "news_url" text;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "last_success_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "response_time_ms" integer;--> statement-breakpoint
ALTER TABLE "article_snapshots" ADD CONSTRAINT "article_snapshots_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_snapshots" ADD CONSTRAINT "article_snapshots_radar_item_id_radar_items_id_fk" FOREIGN KEY ("radar_item_id") REFERENCES "public"."radar_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_queue" ADD CONSTRAINT "editorial_queue_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_queue" ADD CONSTRAINT "editorial_queue_snapshot_id_article_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."article_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_queue" ADD CONSTRAINT "editorial_queue_radar_item_id_radar_items_id_fk" FOREIGN KEY ("radar_item_id") REFERENCES "public"."radar_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_queue" ADD CONSTRAINT "editorial_queue_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_queue" ADD CONSTRAINT "editorial_queue_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_job_id_import_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."import_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_queue_item_id_editorial_queue_id_fk" FOREIGN KEY ("queue_item_id") REFERENCES "public"."editorial_queue"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "snapshots_url_hash_idx" ON "article_snapshots" USING btree ("url","content_hash");--> statement-breakpoint
CREATE INDEX "snapshots_source_idx" ON "article_snapshots" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "queue_status_idx" ON "editorial_queue" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "queue_source_idx" ON "editorial_queue" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "import_items_job_idx" ON "import_items" USING btree ("job_id");
CREATE TYPE "public"."radar_item_status" AS ENUM('novo', 'analisando', 'importado', 'ignorado');--> statement-breakpoint
CREATE TABLE "radar_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"excerpt" text,
	"image_url" text,
	"published_at" timestamp with time zone,
	"content_hash" text NOT NULL,
	"status" "radar_item_status" DEFAULT 'novo' NOT NULL,
	"duplicate_of_article_id" uuid,
	"duplicate_score" integer,
	"imported_article_id" uuid,
	"payload" jsonb,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid
);
--> statement-breakpoint
ALTER TABLE "radar_items" ADD CONSTRAINT "radar_items_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radar_items" ADD CONSTRAINT "radar_items_duplicate_of_article_id_articles_id_fk" FOREIGN KEY ("duplicate_of_article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radar_items" ADD CONSTRAINT "radar_items_imported_article_id_articles_id_fk" FOREIGN KEY ("imported_article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radar_items" ADD CONSTRAINT "radar_items_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "radar_items_source_hash_idx" ON "radar_items" USING btree ("source_id","content_hash");--> statement-breakpoint
CREATE INDEX "radar_items_status_idx" ON "radar_items" USING btree ("status","detected_at");
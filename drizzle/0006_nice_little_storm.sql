-- 0006 — Web Stories + Traduções + Distribuição (aditiva/reversível)
-- Rollback:
--   DROP TABLE IF EXISTS distribution_audit;
--   DROP TABLE IF EXISTS distribution_jobs;
--   DROP TABLE IF EXISTS distribution_channels;
--   DROP TABLE IF EXISTS article_translations;
--   ALTER TABLE webstory_slides DROP COLUMN IF EXISTS image_url;
--   ALTER TABLE articles DROP COLUMN IF EXISTS distribution_overrides;

-- ── Traduções derivadas (seções 48/49) — PT é sempre a fonte ──
CREATE TABLE "article_translations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "article_id" uuid NOT NULL REFERENCES "articles"("id") ON DELETE cascade,
  "language" text NOT NULL CHECK ("language" IN ('en', 'es')),
  "title" text NOT NULL,
  "subtitle" text,
  "summary" text,
  "content" text,
  "seo_title" text,
  "seo_description" text,
  "slug" text NOT NULL,
  "status" text NOT NULL DEFAULT 'gerando' CHECK ("status" IN ('gerando', 'publicada', 'erro', 'desatualizada')),
  "source_version" integer NOT NULL DEFAULT 1,
  "error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "article_translations_article_language_unique" UNIQUE ("article_id", "language")
);
--> statement-breakpoint
CREATE INDEX "translations_language_status_idx" ON "article_translations" ("language", "status");
--> statement-breakpoint
CREATE UNIQUE INDEX "translations_slug_idx" ON "article_translations" ("slug");

-- ── Canais de distribuição (configuração global §26) ──
CREATE TABLE "distribution_channels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "channel" text NOT NULL UNIQUE,
  "mode" text NOT NULL DEFAULT 'off' CHECK ("mode" IN ('off', 'manual', 'auto')),
  "config" jsonb,
  "updated_by" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "distribution_channels" ("channel", "mode") VALUES
  ('webstory', 'auto'),
  ('translate_en', 'auto'),
  ('translate_es', 'auto'),
  ('facebook', 'off'),
  ('instagram', 'off'),
  ('whatsapp', 'off'),
  ('telegram', 'off'),
  ('linkedin', 'off'),
  ('x', 'off'),
  ('conexao_id', 'auto')
ON CONFLICT ("channel") DO NOTHING;

-- ── Jobs de distribuição (idempotência por notícia+canal §31) ──
CREATE TABLE "distribution_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "article_id" uuid NOT NULL REFERENCES "articles"("id") ON DELETE cascade,
  "channel" text NOT NULL,
  "status" text NOT NULL DEFAULT 'pendente' CHECK ("status" IN ('pendente', 'processando', 'publicado', 'erro', 'nao_configurado', 'cancelado')),
  "external_id" text,
  "external_url" text,
  "error" text,
  "attempts" integer NOT NULL DEFAULT 0,
  "next_retry_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "distribution_jobs_article_channel_unique" UNIQUE ("article_id", "channel")
);
--> statement-breakpoint
CREATE INDEX "distribution_jobs_status_next_idx" ON "distribution_jobs" ("status", "next_retry_at");

-- ── Auditoria das ações de distribuição (§74) ──
CREATE TABLE "distribution_audit" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid REFERENCES "distribution_jobs"("id") ON DELETE set null,
  "article_id" uuid,
  "action" text NOT NULL,
  "actor_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "distribution_audit_article_idx" ON "distribution_audit" ("article_id");

-- ── Web Story: URL de imagem no slide (feed externo não tem media row) ──
ALTER TABLE "webstory_slides" ADD COLUMN "image_url" text;

-- ── Sobrescrita por notícia da distribuição (§27) ──
ALTER TABLE "articles" ADD COLUMN "distribution_overrides" jsonb;

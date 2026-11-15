-- PRT 015 · MÓDULO B — NATUREZA EDITORIAL (classificação antes de qualquer publicação).
-- publicacao_administrativa NUNCA entra no feed automaticamente; oportunidade e
-- revisao_editorial vão para decisão humana. nature NULL = histórica (permanece).
CREATE TYPE "public"."editorial_nature" AS ENUM('noticia_jornalistica', 'publicacao_administrativa', 'oportunidade', 'revisao_editorial');--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "nature" "editorial_nature";--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "nature_reason" text;--> statement-breakpoint
CREATE INDEX "articles_nature_idx" ON "articles" USING btree ("nature");

-- Conexão News FASE 2 (GATE 2C) — identidade do artigo canônico PortalBSF.
-- Migração ADITIVA e não-destrutiva: duas colunas novas + índice único parcial.
-- Rollback documentado:
--   DROP INDEX IF EXISTS "articles_source_identity_idx";
--   ALTER TABLE "articles" DROP COLUMN IF EXISTS "source_article_id";
--   ALTER TABLE "articles" DROP COLUMN IF EXISTS "source_system";
ALTER TABLE "articles" ADD COLUMN "source_system" text;
ALTER TABLE "articles" ADD COLUMN "source_article_id" text;
CREATE UNIQUE INDEX "articles_source_identity_idx"
  ON "articles" ("source_system", "source_article_id")
  WHERE "source_system" IS NOT NULL AND "source_article_id" IS NOT NULL;

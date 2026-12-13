-- 0006 — Alinhamento do enum article_destaque ao PADRÃO CONEXÃO DE NOTÍCIAS
-- (none / home / featured / urgent). Remapeia os valores legados:
--   manchete → featured · secundaria/destaque → home
ALTER TYPE "article_destaque" ADD VALUE IF NOT EXISTS 'home';
ALTER TYPE "article_destaque" ADD VALUE IF NOT EXISTS 'featured';
ALTER TYPE "article_destaque" ADD VALUE IF NOT EXISTS 'urgent';
UPDATE "articles" SET "destaque" = 'featured' WHERE "destaque" = 'manchete';
UPDATE "articles" SET "destaque" = 'home' WHERE "destaque" IN ('secundaria', 'destaque');

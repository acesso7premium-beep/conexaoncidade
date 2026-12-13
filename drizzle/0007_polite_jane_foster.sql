-- 0007 — Miniatura no Conexão Agora (live_updates.image_url)
-- + preenche a partir do artigo vinculado (url = /noticia/<slug>)
ALTER TABLE "live_updates" ADD COLUMN IF NOT EXISTS "image_url" text;
UPDATE "live_updates" lu
SET "image_url" = a."image_card"
FROM "articles" a
WHERE '/noticia/' || a."slug" = lu."url"
  AND a."image_card" IS NOT NULL
  AND lu."image_url" IS NULL;

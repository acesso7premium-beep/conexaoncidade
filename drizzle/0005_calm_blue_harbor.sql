-- Conexão Ads — Fase 0.9: novas posições (migration reversível/aditiva)
-- Reverter: DELETE FROM "ad_slots" WHERE "code" IN (...);

INSERT INTO "ad_slots"
  ("code", "name", "page_type", "description", "allowed_formats", "desktop_sizes", "tablet_sizes", "mobile_sizes", "active")
VALUES
  ('AD-TV-01', 'Conexão TV — Banner do Player', 'tv', 'Banner próximo ao player do Conexão TV (seção 28)', '["banner"]', '["970x90","728x90"]', '["728x90"]', '["320x100"]', true),
  ('AD-TV-PREROLL', 'Conexão TV — Pré-roll', 'tv', 'Vídeo publicitário antes do conteúdo. INFRA — ativa somente com integração de player (seções 28/29)', '["video"]', NULL, NULL, NULL, false),
  ('AD-TV-MIDROLL', 'Conexão TV — Mid-roll', 'tv', 'Vídeo publicitário em conteúdos longos. INFRA — ativa somente com integração de player (seções 28/30)', '["video"]', NULL, NULL, NULL, false),
  ('AD-MOBILE-ANCHOR', 'Âncora Mobile', 'global', 'Barra fixa inferior no mobile, fechável pelo usuário (seção 31)', '["banner"]', NULL, NULL, '["320x50","320x100"]', true),
  ('AD-INTERSTITIAL', 'Interstitial', 'global', 'Tela entre navegações. INFRA — NÃO ativo por padrão; exige frequency cap, allowlist de páginas e intervalo mínimo (seção 32)', '["banner"]', NULL, NULL, NULL, false)
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint

-- CONEXAO-NETWORK-FASE-C-R01 — ROLLBACK da migração 0013_journalistic_network.sql
-- Reversível e testado em banco de DEV (nunca produção).

BEGIN;

-- 1. Tabelas novas (dependentes primeiro)
DROP TABLE IF EXISTS clipping_records;
DROP TABLE IF EXISTS thematic_editions;
DROP TABLE IF EXISTS thematic_networks;
DROP TABLE IF EXISTS partner_integrations;
DROP TABLE IF EXISTS promotion_events;
DROP TABLE IF EXISTS news_promotions;
DROP TABLE IF EXISTS journalist_credentials;
DROP TABLE IF EXISTS editorial_decisions;
DROP TABLE IF EXISTS delivery_attempts;
DROP TABLE IF EXISTS release_recipients;
DROP TABLE IF EXISTS release_assets;
DROP TABLE IF EXISTS media_assets;
DROP TABLE IF EXISTS release_versions;
DROP TABLE IF EXISTS press_releases;

-- 2. Enums das tabelas novas
DROP TYPE IF EXISTS confirmation_source;
DROP TYPE IF EXISTS clipping_status;
DROP TYPE IF EXISTS thematic_status;
DROP TYPE IF EXISTS integration_status;
DROP TYPE IF EXISTS integration_kind;
DROP TYPE IF EXISTS promotion_event_kind;
DROP TYPE IF EXISTS promotion_status;
DROP TYPE IF EXISTS promotion_kind;
DROP TYPE IF EXISTS decision_kind;
DROP TYPE IF EXISTS attempt_status;
DROP TYPE IF EXISTS delivery_status;
DROP TYPE IF EXISTS channel_kind;
DROP TYPE IF EXISTS recipient_kind;
DROP TYPE IF EXISTS media_visibility;
DROP TYPE IF EXISTS media_kind;
DROP TYPE IF EXISTS release_status;
DROP TYPE IF EXISTS credential_status;
DROP TYPE IF EXISTS credential_kind;

-- 3. Reverter ALTERs nas tabelas da FASE B
ALTER TABLE publishers DROP COLUMN IF EXISTS settings;
ALTER TABLE publishers DROP COLUMN IF EXISTS editorias;
ALTER TABLE publishers DROP COLUMN IF EXISTS logo_url;
ALTER TABLE publishers ALTER COLUMN status SET DATA TYPE text USING status::text;
ALTER TABLE publishers ALTER COLUMN status SET DEFAULT 'ativo';
ALTER TABLE journalists DROP COLUMN IF EXISTS coverage;
ALTER TABLE journalists DROP COLUMN IF EXISTS editorias;
ALTER TABLE journalists DROP COLUMN IF EXISTS specialties;
ALTER TABLE institutions DROP COLUMN IF EXISTS contacts;
ALTER TABLE institutions DROP COLUMN IF EXISTS area_atuacao;
ALTER TABLE institutions DROP COLUMN IF EXISTS tipo;
ALTER TABLE institutions DROP COLUMN IF EXISTS cnpj;

DROP TYPE IF EXISTS institution_kind;
DROP TYPE IF EXISTS publisher_status;

COMMIT;

-- CONEXAO-NETWORK-FASE-D-R01 — ROLLBACK da migração 0014_fase_d_assets.sql
-- Reversível e testado em banco de DEV (nunca produção).

BEGIN;

DROP TABLE IF EXISTS offer_price_log;
DROP TABLE IF EXISTS offers;
DROP TYPE IF EXISTS offer_status;

ALTER TABLE sites DROP COLUMN IF EXISTS terms_version;
ALTER TABLE sites DROP COLUMN IF EXISTS activated_at;

COMMIT;

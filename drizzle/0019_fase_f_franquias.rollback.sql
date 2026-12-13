-- CONEXAO-NETWORK-FASE-F-R01 — ROLLBACK da migração 0016_fase_f_franquias.sql
-- Reversível e testado em banco de DEV (nunca produção).

BEGIN;

DROP TABLE IF EXISTS territory_reservations;
DROP TABLE IF EXISTS franchise_contracts;
DROP TABLE IF EXISTS franchise_plans;

DROP TYPE IF EXISTS reservation_status;
DROP TYPE IF EXISTS contract_status;

COMMIT;

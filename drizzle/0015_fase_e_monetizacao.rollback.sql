-- CONEXAO-NETWORK-FASE-E-R01 — ROLLBACK da migração 0015_fase_e_monetizacao.sql
-- Reversível e testado em banco de DEV (nunca produção).

BEGIN;

DROP TABLE IF EXISTS participant_subscriptions;
DROP TABLE IF EXISTS subscription_plans;
DROP TABLE IF EXISTS affiliate_attributions;
DROP TABLE IF EXISTS affiliate_opportunities;
DROP TABLE IF EXISTS gamification_scores;
DROP TABLE IF EXISTS gamification_events;
DROP TABLE IF EXISTS gamification_goals;
DROP TABLE IF EXISTS agencies;

DROP TYPE IF EXISTS subscription_status;
DROP TYPE IF EXISTS attribution_kind;
DROP TYPE IF EXISTS affiliate_opportunity_status;
DROP TYPE IF EXISTS gamification_event_type;
DROP TYPE IF EXISTS agency_status;

ALTER TABLE ad_orders DROP COLUMN IF EXISTS agency_id;
ALTER TABLE ad_orders DROP COLUMN IF EXISTS tenant_id;
ALTER TABLE ad_campaigns DROP COLUMN IF EXISTS tenant_id;

COMMIT;

-- PRT 004 · FASE B — ROLLBACK da migração 0012_network_foundation.sql
-- Reversível e testado em banco de desenvolvimento (nunca produção).
-- Ordem topológica: dependentes primeiro (validado por teste real de
-- rollback→reapply no banco de homologação local).

BEGIN;

DROP TABLE IF EXISTS content_distributions;
DROP TABLE IF EXISTS network_audit_events;
DROP TABLE IF EXISTS journalist_publishers;
DROP TABLE IF EXISTS journalists;
DROP TABLE IF EXISTS institution_members;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS domains;
DROP TABLE IF EXISTS brands;
DROP TABLE IF EXISTS sites;
DROP TABLE IF EXISTS tenant_users;
DROP TABLE IF EXISTS tenant_territories;
DROP TABLE IF EXISTS publishers;
DROP TABLE IF EXISTS institutions;
DROP TABLE IF EXISTS participants;
DROP TABLE IF EXISTS affiliates;
DROP TABLE IF EXISTS tenants;
DROP TABLE IF EXISTS network_roles;
DROP TABLE IF EXISTS territories;

DROP TYPE IF EXISTS relation_status;
DROP TYPE IF EXISTS journalist_status;
DROP TYPE IF EXISTS institution_status;
DROP TYPE IF EXISTS publisher_kind;
DROP TYPE IF EXISTS domain_kind;
DROP TYPE IF EXISTS domain_status;
DROP TYPE IF EXISTS site_status;
DROP TYPE IF EXISTS site_kind;
DROP TYPE IF EXISTS scope_level;
DROP TYPE IF EXISTS tenant_status;
DROP TYPE IF EXISTS territory_level;

COMMIT;

-- ROLLBACK 0039 (aditivo, reversível): remove apenas o que esta migração criou.

DROP TABLE IF EXISTS "fiscal_shares";
DROP TABLE IF EXISTS "fiscal_payments";
DROP TABLE IF EXISTS "fiscal_emissions";
DROP TABLE IF EXISTS "fiscal_advertiser_profiles";

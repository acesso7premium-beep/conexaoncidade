-- PRT 016 FASE C — validade e escopo das autorizações + notificações (aditiva/reversível)
ALTER TABLE governance_items ADD COLUMN IF NOT EXISTS valido_ate TIMESTAMPTZ;
ALTER TABLE governance_items ADD COLUMN IF NOT EXISTS escopo TEXT;
ALTER TABLE governance_items ADD COLUMN IF NOT EXISTS consumida_em TIMESTAMPTZ;
UPDATE governance_items SET valido_ate = now() + interval '30 days'
 WHERE tipo = 'autorizacao' AND valido_ate IS NULL;

-- ROLLBACK 0031 (PRT 020 ADENDO 003 — JANELA 2) — reversível, idempotente.
-- NOTA: a tabela "jobs" NÃO foi criada pela 0031 (colisão com o schema
-- editorial) — removida deste rollback; jobs do adendo = 0032.
--> statement-breakpoint
DROP TABLE IF EXISTS "report_drafts";
--> statement-breakpoint
DROP TABLE IF EXISTS "documentary_checks";
--> statement-breakpoint
DROP TABLE IF EXISTS "fiscal_documents";
--> statement-breakpoint
DROP TABLE IF EXISTS "evidence_captures";
--> statement-breakpoint
DROP TABLE IF EXISTS "channel_snapshots";
--> statement-breakpoint
DROP TABLE IF EXISTS "channels";
--> statement-breakpoint
DROP TABLE IF EXISTS "insertion_orders";

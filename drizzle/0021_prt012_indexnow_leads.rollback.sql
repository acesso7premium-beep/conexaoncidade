-- ROLLBACK PRT 012 (migração 0021) — remove fila IndexNow e leads.
--> statement-breakpoint
DROP TABLE IF EXISTS "indexnow_submissions";--> statement-breakpoint
DROP TABLE IF EXISTS "leads";

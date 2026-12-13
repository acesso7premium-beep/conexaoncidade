-- PRT 017 FASE K — NUMERAÇÃO PERMANENTE DOS ESPAÇOS PUBLICITÁRIOS.
-- O número pertence ao ESPAÇO (não à campanha): permanece quando a
-- campanha é substituída ou a página muda. Sequência inicial pela ordem
-- dos códigos; novos espaços recebem o próximo número disponível.
--> statement-breakpoint
ALTER TABLE "public"."ad_slots" ADD COLUMN IF NOT EXISTS "number" integer;--> statement-breakpoint
UPDATE "public"."ad_slots" s SET "number" = seq.n
FROM (
  SELECT id, row_number() OVER (ORDER BY code) AS n FROM "public"."ad_slots"
) seq WHERE s.id = seq.id AND s."number" IS NULL;--> statement-breakpoint
ALTER TABLE "public"."ad_slots" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ad_slots_number_unique" ON "public"."ad_slots" USING btree ("number");--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_slots"."number" IS 'Número público PERMANENTE do espaço (PRT 017) — nunca reutilizado após exclusão';

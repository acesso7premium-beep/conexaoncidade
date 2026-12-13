-- PRT 012 ADENDO 002 — AD205/AD206 — classificação de tráfego publicitário
-- Aditivo e reversível: adiciona traffic_class em ad_events (default nao_classificado).
-- Eventos históricos permanecem intactos como "nao_classificado" (NUNCA apresentados
-- como tráfego humano confirmado nos relatórios comerciais).
ALTER TABLE "public"."ad_events" ADD COLUMN IF NOT EXISTS "traffic_class" text DEFAULT 'nao_classificado' NOT NULL;
--> statement-breakpoint
COMMENT ON COLUMN "public"."ad_events"."traffic_class" IS 'AD205: visitante|administrativo|desenvolvimento|homologacao|teste|sintetico|bot|suspeito|nao_classificado';

-- PRT 020 ADENDO 012 (FASE C) — EVENTOS DE MÉTRICA VERIFICÁVEIS.
-- ADITIVA: eventos com dedup, fase calculada no SERVIDOR (nunca do cliente),
-- fonte e exclusões. Nenhuma tabela existente é tocada.

CREATE TABLE "ad_metric_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid,
  "piece_ref" text,
  "slot_number" integer,
  "surface" text,
  "device" text,
  "city_slug" text,
  "kind" text NOT NULL,
  "phase" text NOT NULL,
  "source" text NOT NULL DEFAULT 'portal',
  "dedup_key" text,
  "excluded" boolean NOT NULL DEFAULT false,
  "exclusion_reason" text,
  "occurred_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "ad_metric_events_dedup_unique" ON "ad_metric_events" ("dedup_key");
CREATE INDEX "ad_metric_events_campaign_period_idx" ON "ad_metric_events" ("campaign_id", "phase", "occurred_at");
CREATE INDEX "ad_metric_events_kind_idx" ON "ad_metric_events" ("kind", "occurred_at");

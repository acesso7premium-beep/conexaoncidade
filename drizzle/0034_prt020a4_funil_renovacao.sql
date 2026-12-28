-- PRT 020 ADENDO DE CONTINUIDADE — D05/D06 (G3 desenvolvimento):
-- funil de vendas sobre leads existentes (estágios parametrizáveis,
-- atribuição e auditoria) e solicitações internas de renovação (nunca
-- envio externo nem cobrança automática). ADITIVA e REVERSÍVEL.
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "stage" text DEFAULT 'lead';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "attributed_to" uuid;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now();
--> statement-breakpoint
COMMENT ON COLUMN "leads"."stage" IS 'lead|qualificacao|proposta|negociacao|aceite|ganho|perda — funil G3';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_renewal_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"dedup_key" text NOT NULL,
	"requested_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_renewal_requests_dedup_unique" UNIQUE("dedup_key")
);--> statement-breakpoint
COMMENT ON COLUMN "ad_renewal_requests"."status" IS 'rascunho|cancelado|concluido — renovação só por solicitação, sem débito/envio automático';

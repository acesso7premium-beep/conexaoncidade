-- PORTAL MÓDULO FISCAL (autorizado em DEV, 2027-01-01) — 0039 ADITIVA.
-- Integração Portal↔ATHUSS Fiscal: perfil fiscal de anunciantes, preparação
-- de emissões (NUNCA emissão real nesta fase), importação PRIVADA de XML/PDF,
-- vencimentos/pagamentos e compartilhamento autorizado com contador.
-- Nenhuma tabela existente é tocada; dados exclusivamente fictícios em DEV.

CREATE TABLE "fiscal_advertiser_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "advertiser_id" uuid NOT NULL,
  "cnpj" text,
  "inscricao_municipal" text,
  "razao_social" text,
  "regime" text,
  "municipio" text,
  "endereco_fiscal" text,
  "email_fiscal" text,
  "status" text NOT NULL DEFAULT 'rascunho',
  "updated_by" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "fiscal_advertiser_profiles_adv_unique" ON "fiscal_advertiser_profiles" ("advertiser_id");

CREATE TABLE "fiscal_emissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "pi_id" uuid,
  "campaign_id" uuid,
  "status" text NOT NULL DEFAULT 'preparado',
  "chave_idempotencia" text NOT NULL,
  "competencia" text,
  "valor_bruto_cents" integer,
  "valor_liquido_cents" integer,
  "comissao_cents" integer,
  "tomador_cnpj" text,
  "tomador_nome" text,
  "protocolo" text,
  "chave_acesso" text,
  "xml_sha256" text,
  "pdf_sha256" text,
  "storage_ref" text,
  "marca_mock" text,
  "motivo" text,
  "emissao_em" timestamp with time zone,
  "cancelada_em" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "fiscal_emissions_dedup_unique" ON "fiscal_emissions" ("chave_idempotencia");
CREATE INDEX "fiscal_emissions_pi_idx" ON "fiscal_emissions" ("pi_id", "competencia");

CREATE TABLE "fiscal_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "emission_id" uuid NOT NULL,
  "due_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "metodo" text,
  "status" text NOT NULL DEFAULT 'pendente',
  "obs" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX "fiscal_payments_emission_idx" ON "fiscal_payments" ("emission_id", "due_at");

CREATE TABLE "fiscal_shares" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "emission_id" uuid NOT NULL,
  "recipient_user_id" text NOT NULL,
  "papel" text NOT NULL DEFAULT 'contador',
  "granted_by" uuid,
  "valid_until" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX "fiscal_shares_emission_idx" ON "fiscal_shares" ("emission_id", "recipient_user_id");

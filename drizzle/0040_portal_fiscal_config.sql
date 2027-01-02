-- PORTAL MÓDULO FISCAL — CONFIGURAÇÃO SEGURA (0040, autorizado 2027-01-02).
-- Cofre chave/valor para dados do emitente, certificado (METADADOS — a
-- chave privada NUNCA entra aqui), credenciamento e parâmetros do
-- contador. Valores sensíveis ficam CIFRADOS (AES-256-GCM, chave fora
-- do banco); chaves públicas ficam em "publico". Auditoria mínima.

CREATE TABLE "fiscal_config" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "chave" text NOT NULL,
  "valor_cifrado" text,
  "publico" text,
  "atualizado_por" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "fiscal_config_chave_unique" ON "fiscal_config" ("chave");

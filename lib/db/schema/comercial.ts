import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * PRT 019 — CENTRAL COMERCIAL (FASE B). Preços VERSIONADOS (NULL = sob
 * consulta), reservas com confirmação humana obrigatória e propostas
 * com snapshot. Nada aqui ativa veiculação ou cobrança por si só.
 */

export const adSlotPrices = pgTable(
  "ad_slot_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slotId: uuid("slot_id").notNull(),
    territorySlug: text("territory_slug"),
    periodDays: integer("period_days").notNull().default(30),
    /** Centavos BRL; NULL = SOB CONSULTA (nunca R$ 0 inventado). */
    priceCents: integer("price_cents"),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
    validTo: timestamp("valid_to", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_slot_prices_lookup_idx").on(t.slotId, t.territorySlug, t.validFrom)]
);

export const adReservations = pgTable(
  "ad_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slotId: uuid("slot_id").notNull(),
    territorySlug: text("territory_slug"),
    orgName: text("org_name"),
    contact: text("contact"),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    /** SOLICITADA|EM_ANALISE|HOLD|CONFIRMADA|REJEITADA|CANCELADA|EXPIRADA. */
    status: text("status").notNull().default("SOLICITADA"),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull(),
    reason: text("reason"),
    confirmedBy: uuid("confirmed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("ad_reservations_idempotency_unique").on(t.idempotencyKey),
    index("ad_reservations_slot_period_idx").on(t.slotId, t.periodStart, t.periodEnd),
  ]
);

export const adProposals = pgTable(
  "ad_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    origin: text("origin").notNull(),
    /** Snapshot imutável dos itens (slot, período, preço na versão vigente). */
    items: jsonb("items").notNull(),
    /** Soma em centavos; NULL = sob consulta em ao menos um item. */
    totalCents: integer("total_cents"),
    status: text("status").notNull().default("rascunho"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    idempotencyKey: text("idempotency_key"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    /** PRT 020 C05 — vínculo com o lead (tabela leads, origem LGPD). */
    leadId: uuid("lead_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_proposals_idempotency_unique").on(t.idempotencyKey)]
);

/**
 * PRT 020 C02/C03 — configuração por slot: capacidade, exclusividade e
 * TTL de HOLD. NULL = sem valor de negócio definido (nunca escolhido
 * pelo agente); exclusividade desativada por padrão.
 */
export const adSlotConfigs = pgTable(
  "ad_slot_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slotId: uuid("slot_id").notNull(),
    /** NULL = sem limite configurado → disponibilidade "indisponível/sob consulta". */
    capacity: integer("capacity"),
    exclusivity: boolean("exclusivity").notNull().default(false),
    /** NULL = usa padrão do sistema. */
    holdTtlMinutes: integer("hold_ttl_minutes"),
    updatedBy: uuid("updated_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_slot_configs_slot_unique").on(t.slotId)]
);

/**
 * PRT 020 C04 — pacotes comerciais. active=false até aprovação de
 * política comercial (G3); items = snapshot congelado na proposta.
 */
export const adPackages = pgTable(
  "ad_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    items: jsonb("items").notNull(),
    /** Desconto em centavos (NULL = sem desconto). */
    discountCents: integer("discount_cents"),
    active: boolean("active").notNull().default(false),
    validFrom: timestamp("valid_from", { withTimezone: true }),
    validTo: timestamp("valid_to", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_packages_code_unique").on(t.code)]
);

/**
 * PRT 020 ADENDO 001 — controles de exibição por escopo, com publicidade
 * comercial e histórica INDEPENDENTES. Ausência de controle = comportamento
 * atual preservado (nada desativado por padrão).
 */
export const adDisplayControls = pgTable(
  "ad_display_controls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scope: text("scope").notNull(),
    targetKey: text("target_key").notNull(),
    kind: text("kind").notNull().default("comercial"),
    enabled: boolean("enabled").notNull().default(true),
    validFrom: timestamp("valid_from", { withTimezone: true }),
    validTo: timestamp("valid_to", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_display_controls_scope_target_kind_unique").on(t.scope, t.targetKey, t.kind)]
);

/**
 * PRT 020 ADENDO 001 — modo de exibição de campanha histórica.
 * Preferencial: 'original' (peças do período).
 */
export const adCampaignHistoryModes = pgTable(
  "ad_campaign_history_modes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").notNull(),
    mode: text("mode").notNull().default("original"),
    configuredBy: uuid("configured_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_campaign_history_modes_campaign_unique").on(t.campaignId)]
);

/**
 * PRT 020 ADENDO 001 — visualizações históricas SEPARADAS das
 * impressões comerciais atuais (métricas independentes, imutáveis).
 */
export const adHistoryViews = pgTable(
  "ad_history_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id"),
    slotNumber: integer("slot_number"),
    month: integer("month").notNull(),
    year: integer("year").notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
    dedupKey: text("dedup_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("ad_history_views_dedup_unique").on(t.dedupKey),
    index("ad_history_views_campaign_period_idx").on(t.campaignId, t.year, t.month),
  ]
);

/**
 * PRT 020 ADENDO 002 — modo de gerenciamento da campanha.
 * Padrão 'manual' (nenhuma automação implícita).
 */
export const adCampaignAutomation = pgTable(
  "ad_campaign_automation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").notNull(),
    mode: text("mode").notNull().default("manual"),
    updatedBy: uuid("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_campaign_automation_campaign_unique").on(t.campaignId)]
);

/**
 * PRT 020 ADENDO 002 — permissões PERMANENTES por operação do agente.
 * Padrão: aprovacao_humana para TODAS as operações.
 */
export const adAgentPermissions = pgTable(
  "ad_agent_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    operation: text("operation").notNull(),
    policy: text("policy").notNull().default("aprovacao_humana"),
    updatedBy: uuid("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_agent_permissions_operation_unique").on(t.operation)]
);

/** PRT 020 ADENDO 002 — lotes de importação (inventário + relatório). */
export const adImportLotes = pgTable(
  "ad_import_lotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    status: text("status").notNull().default("recebido"),
    files: jsonb("files").notNull(),
    report: jsonb("report"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

/** PRT 020 ADENDO 002 — log IMUTÁVEL de operações do agente. */
export const adAgentOperations = pgTable(
  "ad_agent_operations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    loteId: uuid("lote_id"),
    operation: text("operation").notNull(),
    decision: text("decision").notNull(),
    detail: jsonb("detail"),
    status: text("status").notNull().default("registrado"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_agent_operations_lote_idx").on(t.loteId)]
);

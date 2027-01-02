import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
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

/**
 * PRT 020 ADENDO 003 (JANELA 2) — PI, canais, evidências, fiscal,
 * relatórios e jobs. Tudo nasce rascunho; revisão humana + gates.
 */

export const insertionOrders = pgTable(
  "insertion_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    piNumber: text("pi_number").notNull(),
    revision: text("revision"),
    contractRef: text("contract_ref"),
    campaignName: text("campaign_name").notNull(),
    advertiserName: text("advertiser_name"),
    agencyName: text("agency_name"),
    vehicleName: text("vehicle_name"),
    periodStart: timestamp("period_start", { withTimezone: true }),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    competencia: text("competencia"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    grossCents: integer("gross_cents"),
    commissionCents: integer("commission_cents"),
    netContractCents: integer("net_contract_cents"),
    observations: text("observations"),
    docSha256: text("doc_sha256"),
    status: text("status").notNull().default("rascunho"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("insertion_orders_pi_idx").on(t.piNumber, t.revision)]
);

export const channels = pgTable(
  "channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    link: text("link"),
    metricName: text("metric_name"),
    metricUnit: text("metric_unit"),
    source: text("source"),
    refDate: date("ref_date"),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    observations: text("observations"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const channelSnapshots = pgTable(
  "channel_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id"),
    channelId: uuid("channel_id").notNull(),
    metricValue: text("metric_value").notNull(),
    metricUnit: text("metric_unit"),
    source: text("source"),
    refDate: date("ref_date"),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    frozen: boolean("frozen").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const evidenceCaptures = pgTable(
  "evidence_captures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id"),
    piId: uuid("pi_id"),
    slotNumber: integer("slot_number"),
    kind: text("kind").notNull(),
    declaredAt: timestamp("declared_at", { withTimezone: true }),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    url: text("url"),
    device: text("device"),
    viewport: text("viewport"),
    fileSha256: text("file_sha256"),
    checksumAlg: text("checksum_alg").notNull().default("sha256"),
    classification: text("classification"),
    observations: text("observations"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const fiscalDocuments = pgTable(
  "fiscal_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    piId: uuid("pi_id"),
    number: text("number").notNull(),
    competencia: text("competencia"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    providerName: text("provider_name"),
    takerName: text("taker_name"),
    description: text("description"),
    grossCents: integer("gross_cents"),
    netFiscalCents: integer("net_fiscal_cents"),
    commissionCents: integer("commission_cents"),
    docSha256: text("doc_sha256"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const documentaryChecks = pgTable(
  "documentary_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    piId: uuid("pi_id"),
    code: text("code").notNull(),
    severity: text("severity").notNull().default("media"),
    detail: jsonb("detail"),
    status: text("status").notNull().default("pendente"),
    responsible: text("responsible"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const reportDrafts = pgTable(
  "report_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id"),
    piId: uuid("pi_id"),
    kind: text("kind").notNull(),
    mode: text("mode").notNull().default("manual"),
    title: text("title"),
    data: jsonb("data").notNull(),
    frozen: boolean("frozen").notNull().default(false),
    frozenAt: timestamp("frozen_at", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

export const adJobs = pgTable(
  "ad_processing_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("pendente"),
    progress: integer("progress").default(0),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    deadLetter: boolean("dead_letter").notNull().default(false),
    payload: jsonb("payload"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

/** PRT 020 ADENDO 004 — aprovações de operação (execução supervisionada). */
export const adOperationApprovals = pgTable(
  "ad_operation_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id"),
    operation: text("operation").notNull(),
    status: text("status").notNull().default("PROPOSTA"),
    artifactHash: text("artifact_hash"),
    scope: jsonb("scope"),
    environment: text("environment").notNull().default("dev"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_operation_approvals_job_idx").on(t.jobId, t.status)]
);

/** PRT 020 ADENDO DE CONTINUIDADE — D06: renovação interna (dedup). */
export const adRenewalRequests = pgTable(
  "ad_renewal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").notNull(),
    status: text("status").notNull().default("rascunho"),
    dedupKey: text("dedup_key").notNull(),
    requestedBy: uuid("requested_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_renewal_requests_dedup_unique").on(t.dedupKey)]
);

/** PRT 020 ADENDO 007 — D01: vínculo pessoa↔anunciante (Conexão ID). */
export const advertiserMemberships = pgTable(
  "advertiser_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    advertiserId: uuid("advertiser_id").notNull(),
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("leitor"),
    status: text("status").notNull().default("pendente"),
    inviteToken: text("invite_token"),
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("advertiser_memberships_token_unique").on(t.inviteToken),
    unique("advertiser_memberships_adv_user_unique").on(t.advertiserId, t.userId),
  ]
);

/** PRT 020 ADENDO 011 — eventos de redirecionamento (contingência autorizada; sem PII). */
export const redirectEvents = pgTable(
  "redirect_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    class: text("class").notNull().default("normal"),
    peca: text("peca"),
    slot: integer("slot"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("redirect_events_slug_idx").on(t.slug, t.occurredAt)]
);

/**
 * PRT 020 ADENDO 012 (FASE A, 0037) — trilha IMUTÁVEL de decisões de
 * agendamento/publicação: quem, papel, snapshot do escopo aprovado,
 * hash, horário agendado, aprovação vinculada e revogação. Revisões
 * posteriores criam novas linhas — nada é reescrito.
 */
export const adScheduleTrail = pgTable(
  "ad_schedule_trail",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").notNull(),
    action: text("action").notNull(),
    actorUserId: text("actor_user_id"),
    actorRole: text("actor_role"),
    scopeSnapshot: jsonb("scope_snapshot"),
    scopeHash: text("scope_hash"),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    approvalId: uuid("approval_id"),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_schedule_trail_campaign_idx").on(t.campaignId, t.createdAt)]
);

/**
 * PRT 020 ADENDO 012 (FASE C, 0038) — eventos de métrica verificáveis.
 * Fase SEMPRE calculada no servidor (timestamp real × janela aprovada
 * imutável — nunca parâmetro do cliente); dedup por chave opaca única;
 * exclusões (teste/bot/prefetch/HEAD) registradas com motivo. Sem PII.
 */
export const adMetricEvents = pgTable(
  "ad_metric_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id"),
    /** Hash/id opaco da peça (nunca nome/PII). */
    pieceRef: text("piece_ref"),
    slotNumber: integer("slot_number"),
    surface: text("surface"),
    device: text("device"),
    citySlug: text("city_slug"),
    /** render_servido | impressao_visivel | clique. */
    kind: text("kind").notNull(),
    /** CORTESIA|CONTRATUAL|HISTORICA|TESTE_PREVIEW|NAO_ATRIBUIDA. */
    phase: text("phase").notNull(),
    source: text("source").notNull().default("portal"),
    dedupKey: text("dedup_key"),
    excluded: boolean("excluded").notNull().default(false),
    exclusionReason: text("exclusion_reason"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ad_metric_events_dedup_unique").on(t.dedupKey),
    index("ad_metric_events_campaign_period_idx").on(t.campaignId, t.phase, t.occurredAt),
    index("ad_metric_events_kind_idx").on(t.kind, t.occurredAt),
  ]
);

/**
 * PORTAL MÓDULO FISCAL (0039, autorizado em DEV em 2027-01-01) —
 * integração Portal↔ATHUSS Fiscal. Perfil fiscal de anunciantes,
 * preparação de emissões (NUNCA emissão real nesta fase — tudo MOCK/
 * SIMULADO), importação PRIVADA de XML/PDF, vencimentos/pagamentos e
 * compartilhamento autorizado com contador. Dados fictícios em DEV.
 */
export const fiscalAdvertiserProfiles = pgTable(
  "fiscal_advertiser_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    advertiserId: uuid("advertiser_id").notNull(),
    cnpj: text("cnpj"),
    inscricaoMunicipal: text("inscricao_municipal"),
    razaoSocial: text("razao_social"),
    regime: text("regime"),
    municipio: text("municipio"),
    enderecoFiscal: text("endereco_fiscal"),
    emailFiscal: text("email_fiscal"),
    status: text("status").notNull().default("rascunho"),
    updatedBy: uuid("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fiscal_advertiser_profiles_adv_unique").on(t.advertiserId)]
);

export const fiscalEmissions = pgTable(
  "fiscal_emissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    piId: uuid("pi_id"),
    campaignId: uuid("campaign_id"),
    status: text("status").notNull().default("preparado"),
    chaveIdempotencia: text("chave_idempotencia").notNull(),
    competencia: text("competencia"),
    valorBrutoCents: integer("valor_bruto_cents"),
    valorLiquidoCents: integer("valor_liquido_cents"),
    comissaoCents: integer("comissao_cents"),
    tomadorCnpj: text("tomador_cnpj"),
    tomadorNome: text("tomador_nome"),
    protocolo: text("protocolo"),
    chaveAcesso: text("chave_acesso"),
    xmlSha256: text("xml_sha256"),
    pdfSha256: text("pdf_sha256"),
    storageRef: text("storage_ref"),
    marcaMock: text("marca_mock"),
    motivo: text("motivo"),
    emissaoEm: timestamp("emissao_em", { withTimezone: true }),
    canceladaEm: timestamp("cancelada_em", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("fiscal_emissions_dedup_unique").on(t.chaveIdempotencia),
    index("fiscal_emissions_pi_idx").on(t.piId, t.competencia),
  ]
);

export const fiscalPayments = pgTable(
  "fiscal_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    emissionId: uuid("emission_id").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    metodo: text("metodo"),
    status: text("status").notNull().default("pendente"),
    obs: text("obs"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fiscal_payments_emission_idx").on(t.emissionId, t.dueAt)]
);

export const fiscalShares = pgTable(
  "fiscal_shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    emissionId: uuid("emission_id").notNull(),
    recipientUserId: text("recipient_user_id").notNull(),
    papel: text("papel").notNull().default("contador"),
    grantedBy: uuid("granted_by"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fiscal_shares_emission_idx").on(t.emissionId, t.recipientUserId)]
);

/**
 * PORTAL MÓDULO FISCAL (0040) — cofre de configuração (emitente,
 * certificado METADADOS, credenciamento, parâmetros do contador).
 * Sensível = valor_cifrado (AES-256-GCM, chave fora do banco);
 * não sensível = publico. Chave privada de certificado NUNCA entra aqui.
 */
export const fiscalConfig = pgTable(
  "fiscal_config",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chave: text("chave").notNull(),
    valorCifrado: text("valor_cifrado"),
    publico: text("publico"),
    atualizadoPor: uuid("atualizado_por"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fiscal_config_chave_unique").on(t.chave)]
);

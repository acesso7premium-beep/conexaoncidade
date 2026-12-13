/**
 * JOURNALISTIC — Rede Jornalística (CONEXAO-NETWORK-FASE-C-R01).
 *
 * C1 iPortal.news · C2 credenciamento · C3 instituições/secretarias ·
 * C4 Press Hub (releases/versões/mídia) · C5 distribuição inteligente ·
 * C6 News Boost (promoções/tracking/integrações) · C7 clipping ·
 * C8 redes temáticas.
 *
 * Regras: texto original da fonte PRESERVADO (rewrites em versões);
 * embargo obrigatório; distribuição idempotente com tentativas e
 * dead-letter; tracking com antifraude (dedupe + clique inválido);
 * compartilhamento de release NÃO abre dados privados do tenant;
 * toda consulta filtrada por tenant no backend.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { articles } from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";
import {
  departments,
  institutionKind,
  institutions,
  journalists,
  publisherStatus,
  publishers,
  sites,
  tenants,
  territories,
} from "@/lib/db/schema/network";

/* ── Enums ───────────────────────────────────────────────────────────── */

export const credentialKind = pgEnum("credential_kind", [
  "instituicao",
  "evento",
  "municipio",
  "veiculo",
]);

export const credentialStatus = pgEnum("credential_status", [
  "solicitado",
  "aprovado",
  "suspenso",
  "revogado",
]);

export const releaseStatus = pgEnum("release_status", [
  "rascunho",
  "em_revisao",
  "aprovado",
  "agendado",
  "embargado",
  "distribuido",
  "corrigido",
  "revogado",
]);

export const mediaKind = pgEnum("media_kind", [
  "foto",
  "video",
  "audio",
  "pdf",
  "documento",
  "logo",
  "material",
]);

export const mediaVisibility = pgEnum("media_visibility", [
  "privado",
  "institucional",
  "rede",
]);

export const recipientKind = pgEnum("recipient_kind", [
  "jornalista",
  "veiculo",
  "portal",
  "miniportal",
  "rede_tematica",
]);

export const channelKind = pgEnum("channel_kind", [
  "painel",
  "email",
  "whatsapp",
  "rss",
  "api",
  "webhook",
]);

export const deliveryStatus = pgEnum("delivery_status", [
  "pendente",
  "entregue",
  "falha",
  "cancelado",
  "revogado",
]);

export const attemptStatus = pgEnum("attempt_status", [
  "sucesso",
  "falha_temporaria",
  "falha_permanente",
  "dead_letter",
]);

export const decisionKind = pgEnum("decision_kind", [
  "recebido",
  "visualizado",
  "em_analise",
  "aceito",
  "publicado",
  "recusado",
  "arquivado",
]);

export const promotionKind = pgEnum("promotion_kind", [
  "noticia",
  "portal",
  "editoria",
  "newsletter",
  "patrocinada",
]);

export const promotionStatus = pgEnum("promotion_status", [
  "programada",
  "ativa",
  "pausada",
  "encerrada",
]);

export const promotionEventKind = pgEnum("promotion_event_kind", [
  "impression",
  "click",
]);

export const integrationKind = pgEnum("integration_kind", [
  "rss",
  "atom",
  "api",
  "webhook",
  "wordpress",
  "feed_json",
]);

export const integrationStatus = pgEnum("integration_status", [
  "pendente_verificacao",
  "ativo",
  "suspenso",
]);

export const thematicStatus = pgEnum("thematic_status", [
  "configurado",
  "ativo",
  "suspenso",
]);

export const clippingStatus = pgEnum("clipping_status", [
  "distribuido",
  "recebido",
  "visualizado",
  "em_analise",
  "aceito",
  "publicado",
  "publicacao_pendente_verificacao",
  "corrigido",
  "removido",
  "recusado",
]);

export const confirmationSource = pgEnum("confirmation_source", [
  "manual",
  "webhook",
  "rss",
  "api",
  "url_registrada",
]);

/* ── C4. Releases (Press Hub) ────────────────────────────────────────── */

export const pressReleases = pgTable(
  "press_releases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    /** Autor institucional (usuário autorizado da secretaria). */
    authorUserId: uuid("author_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** Responsável pela aprovação. */
    approverUserId: uuid("approver_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    territoryId: uuid("territory_id").references(() => territories.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    /**
     * Texto ORIGINAL da fonte — PRESERVADO INTEGRALMENTE (nunca alterado).
     * Reescritas/resumos vivem em release_versions (§13 do PRT).
     */
    bodyOriginal: text("body_original").notNull(),
    status: releaseStatus("status").notNull().default("rascunho"),
    embargoUntil: timestamp("embargo_until", { withTimezone: true }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishAt: timestamp("publish_at", { withTimezone: true }),
    categories: jsonb("categories").$type<string[]>(),
    tags: jsonb("tags").$type<string[]>(),
    credits: text("credits"),
    rights: text("rights"),
    source: text("source"),
    /** Contatos INSTITUCIONAIS (nunca dados pessoais privados). */
    contacts: jsonb("contacts").$type<Record<string, string>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    distributedAt: timestamp("distributed_at", { withTimezone: true }),
    currentVersion: integer("current_version").notNull().default(1),
  },
  (t) => [
    index("press_releases_institution_idx").on(t.institutionId),
    index("press_releases_department_idx").on(t.departmentId),
    index("press_releases_territory_idx").on(t.territoryId),
    index("press_releases_status_idx").on(t.status),
  ]
);

export const releaseVersions = pgTable(
  "release_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => pressReleases.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    /** Texto da VERSÃO (correção/reescrita — nunca toca o original). */
    body: text("body").notNull(),
    changeNote: text("change_note"),
    authorUserId: uuid("author_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("release_versions_release_version_idx").on(t.releaseId, t.version),
  ]
);

/* ── C4 §15. Banco central de mídia ──────────────────────────────────── */

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    kind: mediaKind("kind").notNull(),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** Deduplicação: um único arquivo pode ser referenciado por N releases. */
    sha256: text("sha256").notNull(),
    rights: text("rights"),
    credits: text("credits"),
    author: text("author"),
    visibility: mediaVisibility("visibility").notNull().default("privado"),
    availableUntil: timestamp("available_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("media_assets_sha256_idx").on(t.sha256),
    index("media_assets_institution_idx").on(t.institutionId),
  ]
);

export const releaseAssets = pgTable(
  "release_assets",
  {
    releaseId: uuid("release_id")
      .notNull()
      .references(() => pressReleases.id, { onDelete: "cascade" }),
    mediaAssetId: uuid("media_asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("anexo"),
  },
  (t) => [
    primaryKey({ columns: [t.releaseId, t.mediaAssetId] }),
  ]
);

/* ── C5. Distribuição inteligente ────────────────────────────────────── */

export const releaseRecipients = pgTable(
  "release_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => pressReleases.id, { onDelete: "cascade" }),
    recipientKind: recipientKind("recipient_kind").notNull(),
    recipientId: uuid("recipient_id").notNull(),
    channel: channelKind("channel").notNull().default("painel"),
    status: deliveryStatus("status").notNull().default("pendente"),
    attempts: integer("attempts").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("release_recipients_unique_idx").on(
      t.releaseId,
      t.recipientKind,
      t.recipientId,
      t.channel
    ),
    index("release_recipients_recipient_idx").on(t.recipientKind, t.recipientId),
  ]
);

export const deliveryAttempts = pgTable(
  "delivery_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => releaseRecipients.id, { onDelete: "cascade" }),
    attempt: integer("attempt").notNull(),
    status: attemptStatus("status").notNull(),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("delivery_attempts_recipient_attempt_idx").on(t.recipientId, t.attempt),
  ]
);

/* ── C2/C5 §19. Decisões editoriais (jornalista × release × veículo) ─── */

export const editorialDecisions = pgTable(
  "editorial_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => pressReleases.id, { onDelete: "cascade" }),
    articleId: uuid("article_id").references(() => articles.id, {
      onDelete: "set null",
    }),
    journalistId: uuid("journalist_id")
      .notNull()
      .references(() => journalists.id, { onDelete: "cascade" }),
    publisherId: uuid("publisher_id")
      .notNull()
      .references(() => publishers.id, { onDelete: "cascade" }),
    decision: decisionKind("decision").notNull(),
    publishedUrl: text("published_url"),
    notes: text("notes"),
    decidedAt: timestamp("decided_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("editorial_decisions_release_idx").on(t.releaseId),
    index("editorial_decisions_journalist_idx").on(t.journalistId),
  ]
);

/* ── C2. Credenciamento de jornalistas (com escopo) ──────────────────── */

export const journalistCredentials = pgTable(
  "journalist_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journalistId: uuid("journalist_id")
      .notNull()
      .references(() => journalists.id, { onDelete: "cascade" }),
    kind: credentialKind("kind").notNull(),
    /** Alvo do escopo (instituição/evento/município/veículo). */
    refId: uuid("ref_id").notNull(),
    finalidade: text("finalidade"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    status: credentialStatus("status").notNull().default("solicitado"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    uniqueIndex("journalist_credentials_scope_idx").on(
      t.journalistId,
      t.kind,
      t.refId
    ),
    index("journalist_credentials_kind_ref_idx").on(t.kind, t.refId),
  ]
);

/* ── C6. News Boost — promoções e tracking ───────────────────────────── */

export const newsPromotions = pgTable(
  "news_promotions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: promotionKind("kind").notNull(),
    articleId: uuid("article_id").references(() => articles.id, {
      onDelete: "cascade",
    }),
    publisherId: uuid("publisher_id").references(() => publishers.id, {
      onDelete: "cascade",
    }),
    /** Tenant que vê a promoção (null = rede inteira). */
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    status: promotionStatus("status").notNull().default("programada"),
    weight: integer("weight").notNull().default(100),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("news_promotions_article_idx").on(t.articleId),
    index("news_promotions_publisher_idx").on(t.publisherId),
    index("news_promotions_status_idx").on(t.status),
  ]
);

export const promotionEvents = pgTable(
  "promotion_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    promotionId: uuid("promotion_id")
      .notNull()
      .references(() => newsPromotions.id, { onDelete: "cascade" }),
    kind: promotionEventKind("kind").notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    targetUrl: text("target_url"),
    /** Antifraude: clique duplicado/inválido marcado explicitamente. */
    valid: boolean("valid").notNull().default(true),
    invalidReason: text("invalid_reason"),
    /** Dedupe: chave única por evento legítimo (null = sem dedupe). */
    dedupeKey: text("dedupe_key"),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("promotion_events_promotion_idx").on(t.promotionId),
    uniqueIndex("promotion_events_dedupe_idx").on(t.dedupeKey),
    index("promotion_events_occurred_idx").on(t.occurredAt),
  ]
);

/* ── C6/C9. Integrações de parceiros (RSS/API/webhook/WordPress) ─────── */

export const partnerIntegrations = pgTable(
  "partner_integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publisherId: uuid("publisher_id")
      .notNull()
      .references(() => publishers.id, { onDelete: "cascade" }),
    kind: integrationKind("kind").notNull(),
    endpoint: text("endpoint"),
    /** Hash do segredo de assinatura de webhooks (nunca o valor). */
    webhookSecretHash: text("webhook_secret_hash"),
    status: integrationStatus("status").notNull().default("pendente_verificacao"),
    config: jsonb("config").$type<Record<string, unknown>>(),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("partner_integrations_publisher_idx").on(t.publisherId),
  ]
);

/* ── C8. Redes temáticas (12 redes, configuração multiportal) ────────── */

export const thematicNetworks = pgTable(
  "thematic_networks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    categories: jsonb("categories").$type<string[]>(),
    description: text("description"),
    status: thematicStatus("status").notNull().default("configurado"),
    config: jsonb("config").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("thematic_networks_key_idx").on(t.key),
    uniqueIndex("thematic_networks_slug_idx").on(t.slug),
  ]
);

export const thematicEditions = pgTable(
  "thematic_editions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    networkId: uuid("network_id")
      .notNull()
      .references(() => thematicNetworks.id, { onDelete: "cascade" }),
    territoryId: uuid("territory_id")
      .notNull()
      .references(() => territories.id, { onDelete: "cascade" }),
    /** Edição municipal — provisionada SOB DEMANDA (nunca páginas vazias em massa). */
    status: thematicStatus("status").notNull().default("configurado"),
    contentConfig: jsonb("content_config").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("thematic_editions_network_territory_idx").on(t.networkId, t.territoryId),
  ]
);

/* ── C7. Clipping ────────────────────────────────────────────────────── */

export const clippingRecords = pgTable(
  "clipping_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => pressReleases.id, { onDelete: "cascade" }),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    publisherId: uuid("publisher_id").references(() => publishers.id, {
      onDelete: "set null",
    }),
    journalistId: uuid("journalist_id").references(() => journalists.id, {
      onDelete: "set null",
    }),
    title: text("title"),
    url: text("url"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    identifiedAt: timestamp("identified_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    evidence: jsonb("evidence").$type<Record<string, unknown>>(),
    source: confirmationSource("source").notNull().default("manual"),
    status: clippingStatus("status").notNull().default("publicado"),
  },
  (t) => [
    index("clipping_release_idx").on(t.releaseId),
    index("clipping_institution_idx").on(t.institutionId),
    index("clipping_publisher_idx").on(t.publisherId),
  ]
);

/* ── ALTERs sobre tabelas da FASE B (C1/C2/C3) ───────────────────────── */
/* publishers.status → publisher_status (enum 7 estados); logo/editorias.
   journalists: especialidades/editorias/cobertura.
   institutions: cnpj/tipo/área/contatos institucionais. */

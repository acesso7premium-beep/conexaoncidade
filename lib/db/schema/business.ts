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
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { articles } from "@/lib/db/schema/editorial";

/**
 * NEGÓCIOS — publicidade (Conexão Ads) e analytics interno.
 * Publicidade sempre claramente identificada (seção 46);
 * analytics respeita privacidade e LGPD (seção 47) — sem IPs crus.
 */

export const adType = pgEnum("ad_type", [
  "banner",
  "card",
  "native",
  "sidebar",
  "interstitial",
  "video",
]);

export const campaignStatus = pgEnum("campaign_status", [
  "rascunho",
  "aguardando",
  "agendada",
  "ativa",
  "pausada",
  "encerrada",
  "cancelada",
  "sem_criativo",
  "erro",
  /** PRT 007 — biblioteca: campanha arquivada pelo Super Admin. */
  "arquivada",
  /** PRT 007 — campanha republicada/restaurada (vigência original preservada). */
  "restaurada",
]);

export const adEventType = pgEnum("ad_event_type", [
  "impression",
  "click",
  "qr_scan",
  "whatsapp_click",
  "conversion",
]);

export const adCampaigns = pgTable(
  "ad_campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Razão social legada — preferir advertiserId (advertisers). */
    advertiser: text("advertiser"),
    advertiserId: uuid("advertiser_id").references(() => advertisers.id, {
      onDelete: "set null",
    }),
    productId: uuid("product_id").references(() => adProducts.id, { onDelete: "set null" }),
    /** FASE E — escopo multi-tenant do motor de ads (aditivo). */
    tenantId: uuid("tenant_id"),
    status: campaignStatus("status").notNull().default("rascunho"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /**
     * PRT 007 — janela de EXIBIÇÃO, separada da vigência original.
     * displayStartsAt NULL => usa startsAt/endsAt originais.
     * displayStartsAt preenchido => janela [displayStartsAt, displayEndsAt];
     * displayEndsAt NULL nessa condição => exibição sem prazo (indeterminado).
     */
    displayStartsAt: timestamp("display_starts_at", { withTimezone: true }),
    displayEndsAt: timestamp("display_ends_at", { withTimezone: true }),
    /** PRT 007 — data de REGISTRO no portal (separada da data original). */
    registeredAt: timestamp("registered_at", { withTimezone: true }),
    /** PRT 007 — data da última republicação/restauração manual. */
    republishedAt: timestamp("republished_at", { withTimezone: true }),
    /** Modelo comercial: periodo_fixo | cpm | cpc | patrocinio | pacote. */
    model: text("model").default("periodo_fixo"),
    budget: integer("budget"),
    priority: integer("priority").notNull().default(5),
    /** Exclusiva: um anunciante ocupa a posição no período. */
    isExclusive: boolean("is_exclusive").notNull().default(false),
    /** Rotação: peso para distribuição equilibrada. */
    weight: integer("weight").notNull().default(1),
    /** Frequency cap: máx. impressões por usuário/sessão em 24h. */
    frequencyCap: integer("frequency_cap"),
    urlTarget: text("url_target"),
    whatsapp: text("whatsapp"),
    utm: text("utm"),
    /**
     * Segmentação: { cities?: string[], categories?: string[],
     * devices?: ("desktop"|"tablet"|"mobile")[], pages?: string[],
     * weekdays?: number[], hourStart?: "HH:mm", hourEnd?: "HH:mm" }.
     */
    targeting: jsonb("targeting"),
    isActive: boolean("is_active").notNull().default(true),
    /** PRT 020 ADENDO 012 (0037) — agendamento: pausa e encerramento auditados. */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedReason: text("closed_reason"),
    /** Hash SHA-256 do snapshot aprovado em vigor (drift invalida ações). */
    scheduleHash: text("schedule_hash"),
    scheduleJobId: uuid("schedule_job_id"),
    /** PRT 009 B.3 — visibilidade na galeria pública /campanhas (independente do status). */
    galleryVisible: boolean("gallery_visible").notNull().default(false),
    /** PRT 009 B.1 — fixação em posição: vence a rotação nos slots vinculados. */
    isPinned: boolean("is_pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("campaigns_status_idx").on(t.status, t.startsAt, t.endsAt),
    index("campaigns_advertiser_idx").on(t.advertiserId),
    index("campaigns_display_idx").on(t.displayStartsAt, t.displayEndsAt),
  ]
);

/** ANUNCIANTES (seção 34) — apenas campos essenciais obrigatórios. */
export const advertisers = pgTable(
  "advertisers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    legalName: text("legal_name"),
    document: text("document"),
    contact: text("contact"),
    email: text("email"),
    phone: text("phone"),
    whatsapp: text("whatsapp"),
    website: text("website"),
    city: text("city"),
    logoUrl: text("logo_url"),
    notes: text("notes"),
    status: text("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("advertisers_name_idx").on(t.name)]
);

/**
 * CRIATIVOS (seções 5/37/38) — imagem, native, vídeo ou responsivo
 * (vários arquivos por viewport — o sistema seleciona o compatível).
 */
export const adCreatives = pgTable(
  "ad_creatives",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => adCampaigns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: adType("type").notNull().default("banner"),
    /** viewport alvo do criativo responsivo: desktop | tablet | mobile | all */
    viewport: text("viewport").notNull().default("all"),
    width: integer("width"),
    height: integer("height"),
    aspectRatio: text("aspect_ratio"),
    fileUrl: text("file_url"),
    alt: text("alt"),
    cta: text("cta"),
    /** HTML seguro — somente quando explicitamente autorizado (seção 74). */
    htmlSafe: text("html_safe"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("creatives_campaign_idx").on(t.campaignId)]
);

/**
 * POSIÇÕES (seções 19/41) — mapa publicitário estável com formatos por
 * viewport. Espaços vazios recolhem (collapse_when_empty — seção 68).
 */
export const adSlots = pgTable("ad_slots", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull(),
  /** PRT 017 — número público PERMANENTE do espaço (pertence ao espaço). */
  number: integer("number"),
  name: text("name").notNull(),
  pageType: text("page_type").notNull().default("home"),
  description: text("description"),
  allowedFormats: jsonb("allowed_formats").$type<string[]>().notNull().default(["responsive"]),
  desktopSizes: jsonb("desktop_sizes").$type<string[]>(),
  tabletSizes: jsonb("tablet_sizes").$type<string[]>(),
  mobileSizes: jsonb("mobile_sizes").$type<string[]>(),
  collapseWhenEmpty: boolean("collapse_when_empty").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("ad_slots_code_idx").on(t.code)]);

/** Vínculo campanha × posição. */
export const adCampaignSlots = pgTable(
  "ad_campaign_slots",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => adCampaigns.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => adSlots.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.slotId] })]
);

/**
 * PRODUTOS COMERCIAIS (seções 6/7) — o cliente compra IMPACTO PREMIUM,
 * não "970x250". Preços no banco/admin, nunca no frontend (seção 59).
 */
export const adProducts = pgTable("ad_products", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  /** Posições incluídas no produto (códigos de ad_slots). */
  includedSlots: jsonb("included_slots").$type<string[]>(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("ad_products_slug_idx").on(t.slug)]);

export const adProductPrices = pgTable(
  "ad_product_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => adProducts.id, { onDelete: "cascade" }),
    city: text("city"),
    periodDays: integer("period_days").notNull().default(30),
    priceCents: integer("price_cents"),
    promotion: text("promotion"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("prices_product_idx").on(t.productId)]
);

/**
 * EVENTOS DE PUBLICIDADE (seções 46/47) — impressões, cliques, QR,
 * WhatsApp e conversões. Bots/preview/refresh abusivo NUNCA contam.
 */
export const adEvents = pgTable(
  "ad_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventType: adEventType("event_type").notNull(),
    campaignId: uuid("campaign_id").references(() => adCampaigns.id, {
      onDelete: "set null",
    }),
    creativeId: uuid("creative_id").references(() => adCreatives.id, { onDelete: "set null" }),
    slotCode: text("slot_code"),
    city: text("city"),
    device: text("device"),
    page: text("page"),
    sessionKey: text("session_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ad_events_campaign_idx").on(t.campaignId, t.eventType, t.createdAt),
    index("ad_events_slot_idx").on(t.slotCode, t.createdAt),
  ]
);

/** QR Codes exclusivos por campanha (seção 50) — scans medidos. */
export const adQrCodes = pgTable("ad_qr_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  campaignId: uuid("campaign_id")
    .notNull()
    .references(() => adCampaigns.id, { onDelete: "cascade" }),
  label: text("label").notNull().default("portal"),
  token: text("token").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("ad_qr_token_idx").on(t.token)]);

/** Pedidos comerciais (seção 42) — calendário/inventário. */
export const adOrders = pgTable(
  "ad_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    advertiserId: uuid("advertiser_id").references(() => advertisers.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => adProducts.id, { onDelete: "set null" }),
    /** FASE E — PI territorial + agência responsável (aditivos). */
    tenantId: uuid("tenant_id"),
    agencyId: uuid("agency_id"),
    status: text("status").notNull().default("proposta"),
    city: text("city"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_status_idx").on(t.status)]
);

/** Cupons (seção 61). */
export const adCoupons = pgTable("ad_coupons", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull(),
  discount: text("discount"),
  productId: uuid("product_id").references(() => adProducts.id, { onDelete: "set null" }),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  limit: integer("limit"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("ad_coupons_code_idx").on(t.code)]);

export const ads = pgTable(
  "ads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").references(() => adCampaigns.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    type: adType("type").notNull().default("banner"),
    slot: text("slot").notNull(),
    content: jsonb("content"),
    imageUrl: text("image_url"),
    targetUrl: text("target_url"),
    weight: integer("weight").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ads_slot_active_idx").on(t.slot, t.isActive)]
);

/**
 * Analytics editorial (seção 47) — eventos por matéria e por portal.
 * Visualizações fraudulentas e refresh repetitivo são filtrados na
 * camada de coleta (Fase 15), nunca no ranking exibido.
 */
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventType: text("event_type").notNull(),
    articleId: uuid("article_id").references((): AnyPgColumn => articles.id, { onDelete: "set null" }),
    userId: uuid("user_id"),
    sessionId: text("session_id"),
    /** Cidade aproximada apenas quando legalmente permitido (LGPD). */
    cityApprox: text("city_approx"),
    device: text("device"),
    payload: jsonb("payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("analytics_article_type_idx").on(t.articleId, t.eventType),
    index("analytics_created_idx").on(t.createdAt),
  ]
);

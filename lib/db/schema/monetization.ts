/**
 * MONETIZATION — FASE E (CONEXAO-NETWORK-FASE-E-R01).
 *
 * Reusa o motor de publicidade existente (adCampaigns/advertisers/
 * adOrders = Pedidos de Inserção/adEvents — produção, 19/19) e adiciona:
 * agências, escopo multi-tenant em campanhas/PIs, gamificação
 * (12 compartilhamentos/dia, 12 convites/semana, bônus a cada 3 extras —
 * CONFIGURÁVEIS), distribuição de oportunidades de afiliados 75/25 e
 * assinaturas (planos parametrizáveis — SEM cobrança real).
 *
 * Regras: sem tráfego artificial; sem spam; antifraude; sem alterar
 * redirecionamentos de afiliados; sem integração financeira real;
 * valores comerciais parametrizáveis (nunca fixos).
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/lib/db/schema/community";
import { tenants } from "@/lib/db/schema/network";
import { adCampaigns, adOrders } from "@/lib/db/schema/business";

/* ── Agências (§19) ──────────────────────────────────────────────────── */

export const agencyStatus = pgEnum("agency_status", [
  "pendente_verificacao",
  "ativo",
  "suspenso",
]);

export const agencies = pgTable(
  "agencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    cnpj: text("cnpj"),
    status: agencyStatus("status").notNull().default("pendente_verificacao"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("agencies_slug_idx").on(t.slug), index("agencies_tenant_idx").on(t.tenantId)]
);

/* ── Gamificação (§23) — regras CONFIGURÁVEIS (12/12/+3 homologação) ──── */

export const gamificationGoal = pgTable(
  "gamification_goals",
  {
    key: text("key").primaryKey(),
    label: text("label").notNull(),
    /** Meta: 12 compartilhamentos/dia, 12 convites/semana, bônus a cada 3. */
    target: integer("target").notNull(),
    period: text("period").notNull(), // "daily" | "weekly"
    bonusPoints: integer("bonus_points").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  () => []
);

export const gamificationEventType = pgEnum("gamification_event_type", [
  "compartilhamento",
  "convite",
]);

export const gamificationEvents = pgTable(
  "gamification_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: gamificationEventType("type").notNull(),
    /** Alvo do evento (artigo compartilhado / convite) — quando aplicável. */
    targetId: text("target_id"),
    points: integer("points").notNull().default(1),
    valid: boolean("valid").notNull().default(true),
    invalidReason: text("invalid_reason"),
    /** Antifraude: dedupe por chave (ex.: user×article×janela). */
    dedupeKey: text("dedupe_key"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("gamification_dedupe_idx").on(t.dedupeKey),
    index("gamification_user_idx").on(t.userId),
    index("gamification_occurred_idx").on(t.occurredAt),
  ]
);

export const gamificationScores = pgTable(
  "gamification_scores",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    points: integer("points").notNull().default(0),
    level: integer("level").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  () => []
);

/* ── Oportunidades de afiliados (§24) — 75% participantes / 25% plataforma ── */

export const affiliateOpportunityStatus = pgEnum("affiliate_opportunity_status", [
  "ativa",
  "pausada",
  "encerrada",
]);

export const affiliateOpportunities = pgTable(
  "affiliate_opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    program: text("program").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    category: text("category"),
    status: affiliateOpportunityStatus("status").notNull().default("ativa"),
    weight: integer("weight").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("affiliate_opp_status_idx").on(t.status)]
);

export const attributionKind = pgEnum("attribution_kind", [
  "participante",
  "plataforma",
]);

export const affiliateAttributions = pgTable(
  "affiliate_attributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => affiliateOpportunities.id, { onDelete: "cascade" }),
    kind: attributionKind("kind").notNull(),
    /** Participante elegível (null quando plataforma). */
    participantUserId: uuid("participant_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** Rodada de distribuição (3 participantes + 1 plataforma). */
    round: text("round").notNull(),
    consentGiven: boolean("consent_given").notNull().default(true),
    /** Antifraude: atribuição única por oportunidade×rodada×participante. */
    dedupeKey: text("dedupe_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("affiliate_attribution_dedupe_idx").on(t.dedupeKey),
    index("affiliate_attribution_opp_idx").on(t.opportunityId),
    index("affiliate_attribution_participant_idx").on(t.participantUserId),
  ]
);

/* ── Assinaturas (§26) — planos parametrizáveis, SEM cobrança real ────── */

export const subscriptionStatus = pgEnum("subscription_status", [
  "ativa",
  "cancelada",
  "vencida",
]);

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    /** VALOR PARAMETRIZÁVEL (centavos) — homologação, nunca definitivo. */
    priceCents: integer("price_cents").notNull(),
    periodDays: integer("period_days").notNull(),
    features: jsonb("features").$type<string[]>(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("subscription_plans_key_idx").on(t.key)]
);

export const participantSubscriptions = pgTable(
  "participant_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "cascade" }),
    status: subscriptionStatus("status").notNull().default("ativa"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** Registro interno — NENHUM pagamento real nesta fase. */
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("participant_subs_user_idx").on(t.userId)]
);

/* ── ALTERs (aditivos e reversíveis) em tabelas existentes ──────────────
   adCampaigns.tenant_id — escopo multi-tenant do motor de ads (§19)
   adOrders.tenant_id + agency_id — Pedidos de Inserção territoriais. */

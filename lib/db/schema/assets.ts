/**
 * ASSETS — Ativos individuais e Achadinhos (CONEXAO-NETWORK-FASE-D-R01).
 *
 * Os 4 ativos digitais usam a tabela `sites` (FASE B: kinds miniportal/
 * achadinhos/vejai/blog). Aqui: ofertas do Achadinhos (individual +
 * catálogo central) com Conexão Score 0-100 e histórico de preço.
 *
 * Regras: desconto real calculado (nunca inventado); links de afiliados
 * SEM substituição oculta; nada de raspagem; nenhuma integração
 * financeira real; oferta abaixo de 70 NUNCA publica automaticamente.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/lib/db/schema/community";
import { sites, tenants } from "@/lib/db/schema/network";

export const offerStatus = pgEnum("offer_status", [
  "rascunho",
  "ativo",
  "expirado",
  "reprovado",
]);

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Ativo individual (site kind achadinhos) — null = catálogo central. */
    siteId: uuid("site_id").references(() => sites.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    description: text("description"),
    priceOriginal: numeric("price_original"),
    priceOffer: numeric("price_offer").notNull(),
    currency: text("currency").notNull().default("BRL"),
    /** Desconto real calculado (0-100) — nunca informado pelo cliente. */
    discountPercent: integer("discount_percent").notNull().default(0),
    category: text("category"),
    /** URL externa validada (SSRF/open redirect) — original preservada. */
    url: text("url").notNull(),
    affiliateProgram: text("affiliate_program"),
    status: offerStatus("status").notNull().default("rascunho"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    /** Conexão Score 0-100 + motivos (trilha auditável). */
    score: integer("score"),
    scoreReasons: jsonb("score_reasons").$type<string[]>(),
    scoreComputedAt: timestamp("score_computed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("offers_site_idx").on(t.siteId),
    index("offers_tenant_idx").on(t.tenantId),
    index("offers_status_idx").on(t.status),
  ]
);

/** Histórico de preço (quando autorizado) — append-only. */
export const offerPriceLog = pgTable(
  "offer_price_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    price: numeric("price").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("offer_price_log_offer_idx").on(t.offerId)]
);

/* ALTER em `sites` (FASE B): ativação pública com aceite das regras. */
/* activated_at timestamptz · terms_version text — ver network.ts */

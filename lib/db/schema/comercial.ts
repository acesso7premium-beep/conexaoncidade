import {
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ad_proposals_idempotency_unique").on(t.idempotencyKey)]
);

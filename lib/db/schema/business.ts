import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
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

export const adCampaigns = pgTable("ad_campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  advertiser: text("advertiser"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  /**
   * Segmentação: cidade, região, categoria, página, dispositivo,
   * período (seção 46). Estrutura documentada em docs/CMS.md.
   */
  targeting: jsonb("targeting"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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

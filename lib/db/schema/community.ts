import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { categories, cities, neighborhoods, topics } from "@/lib/db/schema/taxonomy";

/**
 * COMUNIDADE — Conexão ID: usuários, preferências, salvos, seguidos,
 * alertas, notificações e newsletters (com consentimento LGPD).
 */

export const followTargetType = pgEnum("follow_target_type", [
  "cidade",
  "bairro",
  "categoria",
  "tema",
  "autor",
  "evento",
]);

export const newsletterFrequency = pgEnum("newsletter_frequency", [
  "diaria",
  "semanal",
  "especifica",
]);

export const subscriberStatus = pgEnum("subscriber_status", ["ativo", "descadastrado", "pendente_confirmacao"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name"),
    /** Hash de senha (Argon2/bcrypt) — apenas para login por e-mail. */
    passwordHash: text("password_hash"),
    provider: text("provider"), // "email" | "google" | futuros provedores
    providerId: text("provider_id"),
    avatarUrl: text("avatar_url"),
    role: text("role").notNull().default("leitor"),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)]
);

/** Preferências do usuário — Minha Cidade, bairros, assuntos, canais. */
export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  preferredCityId: uuid("preferred_city_id").references(() => cities.id, {
    onDelete: "set null",
  }),
  preferredNeighborhoodIds: jsonb("preferred_neighborhood_ids").$type<string[]>(),
  followedTopicIds: jsonb("followed_topic_ids").$type<string[]>(),
  newsletterPrefs: jsonb("newsletter_prefs").$type<Record<string, boolean>>(),
  notificationPrefs: jsonb("notification_prefs").$type<Record<string, boolean>>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Notícias salvas. */
export const bookmarks = pgTable(
  "bookmarks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    articleId: uuid("article_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.articleId] }), index("bookmarks_user_idx").on(t.userId)]
);

/** Seguir cidade, bairro, categoria, tema, autor ou evento (seção 20). */
export const follows = pgTable(
  "follows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: followTargetType("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("follows_unique_idx").on(t.userId, t.targetType, t.targetId),
    index("follows_user_idx").on(t.userId),
  ]
);

/** Alerta Conexão (seção 25) — canais: push, e-mail, WhatsApp, Telegram. */
export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    channels: jsonb("channels").$type<string[]>().notNull().default(["push"]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("alerts_user_idx").on(t.userId)]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    data: jsonb("data"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt)]
);

export const newsletters = pgTable(
  "newsletters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    frequency: newsletterFrequency("frequency").notNull().default("diaria"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("newsletters_slug_idx").on(t.slug)]
);

/** Inscritos com consentimento registrado e unsubscribe garantido (seção 45). */
export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    newsletterId: uuid("newsletter_id")
      .notNull()
      .references(() => newsletters.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    /** O13 (PRT 012): cidade opcional para segmentação municipal. */
    city: text("city"),
    /** O13: token de confirmação (double opt-in) — somente SHA-256. */
    confirmTokenHash: text("confirm_token_hash"),
    /** Data/hora e origem do consentimento (LGPD — seção 60). */
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull().defaultNow(),
    status: subscriberStatus("status").notNull().default("ativo"),
    unsubscribeToken: uuid("unsubscribe_token").notNull().defaultRandom(),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("subscribers_newsletter_email_idx").on(t.newsletterId, t.email)]
);

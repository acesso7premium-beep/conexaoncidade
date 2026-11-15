import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { articles } from "@/lib/db/schema/editorial";

/**
 * DISTRIBUIÇÃO E TRADUÇÕES (migration 0006)
 * Web Stories + traduções derivadas + canais sociais + jobs + auditoria.
 */

/** Traduções derivadas (seções 48/49) — PT (articles) é sempre a fonte. */
export const articleTranslations = pgTable(
  "article_translations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references((): AnyPgColumn => articles.id, { onDelete: "cascade" }),
    language: text("language").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    summary: text("summary"),
    content: text("content"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    slug: text("slug").notNull(),
    status: text("status").notNull().default("gerando"),
    sourceVersion: integer("source_version").notNull().default(1),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("article_translations_article_language_unique").on(t.articleId, t.language),
    uniqueIndex("translations_slug_idx").on(t.slug),
    index("translations_language_status_idx").on(t.language, t.status),
  ]
);

/** Canais de distribuição — configuração global (§26). */
export const distributionChannels = pgTable("distribution_channels", {
  id: uuid("id").primaryKey().defaultRandom(),
  channel: text("channel").notNull().unique(),
  mode: text("mode").notNull().default("off"),
  config: jsonb("config"),
  updatedBy: uuid("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Jobs de distribuição — idempotência por UNIQUE(article, channel) (§31). */
export const distributionJobs = pgTable(
  "distribution_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references((): AnyPgColumn => articles.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    status: text("status").notNull().default("pendente"),
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("distribution_jobs_article_channel_unique").on(t.articleId, t.channel),
    index("distribution_jobs_status_next_idx").on(t.status, t.nextRetryAt),
  ]
);

/** Auditoria das ações de distribuição (§74). */
export const distributionAudit = pgTable(
  "distribution_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id").references((): AnyPgColumn => distributionJobs.id, {
      onDelete: "set null",
    }),
    articleId: uuid("article_id"),
    action: text("action").notNull(),
    actorId: uuid("actor_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("distribution_audit_article_idx").on(t.articleId)]
);

import { relations } from "drizzle-orm";
import {
  articleTags,
  articleTopics,
  authors,
  categories,
  cities,
  neighborhoods,
  regions,
  topics,
} from "@/lib/db/schema/taxonomy";
import {
  articles,
  articleVersions,
  auditLogs,
  events,
  jobs,
  liveUpdates,
  scheduledPublications,
  services,
  sources,
} from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";
import { galleries, galleryItems, media, videos, webstories } from "@/lib/db/schema/media";

/**
 * RELAÇÕES DRIZZLE — habilitam `db.query.*.findMany({ with: {...} })`.
 * Arquivo separado para evitar ciclos de importação entre módulos
 * do schema (taxonomy ↔ editorial ↔ media).
 */

export const citiesRelations = relations(cities, ({ one }) => ({
  region: one(regions, { fields: [cities.regionId], references: [regions.id] }),
}));

export const articlesRelations = relations(articles, ({ one, many }) => ({
  category: one(categories, { fields: [articles.categoryId], references: [categories.id] }),
  city: one(cities, { fields: [articles.cityId], references: [cities.id] }),
  neighborhood: one(neighborhoods, {
    fields: [articles.neighborhoodId],
    references: [neighborhoods.id],
  }),
  author: one(authors, { fields: [articles.authorId], references: [authors.id] }),
  topic: one(topics, { fields: [articles.topicId], references: [topics.id] }),
  source: one(sources, { fields: [articles.sourceId], references: [sources.id] }),
  gallery: one(galleries, { fields: [articles.galleryId], references: [galleries.id] }),
  versions: many(articleVersions),
  tags: many(articleTags),
  topics: many(articleTopics),
}));

export const liveUpdatesRelations = relations(liveUpdates, ({ one }) => ({
  city: one(cities, { fields: [liveUpdates.cityId], references: [cities.id] }),
  category: one(categories, { fields: [liveUpdates.categoryId], references: [categories.id] }),
}));

export const scheduledPublicationsRelations = relations(scheduledPublications, ({ one }) => ({
  article: one(articles, {
    fields: [scheduledPublications.articleId],
    references: [articles.id],
  }),
  createdByUser: one(users, {
    fields: [scheduledPublications.createdBy],
    references: [users.id],
  }),
  updatedByUser: one(users, {
    fields: [scheduledPublications.updatedBy],
    references: [users.id],
  }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  city: one(cities, { fields: [events.cityId], references: [cities.id] }),
  category: one(categories, { fields: [events.categoryId], references: [categories.id] }),
}));

export const jobsRelations = relations(jobs, ({ one }) => ({
  city: one(cities, { fields: [jobs.cityId], references: [cities.id] }),
}));

export const servicesRelations = relations(services, ({ one }) => ({
  city: one(cities, { fields: [services.cityId], references: [cities.id] }),
}));

export const sourcesRelations = relations(sources, ({ one }) => ({
  city: one(cities, { fields: [sources.cityId], references: [cities.id] }),
}));

export const galleriesRelations = relations(galleries, ({ many }) => ({
  items: many(galleryItems),
}));

export const mediaRelations = relations(media, ({ many }) => ({
  galleryItems: many(galleryItems),
}));

export const videosRelations = relations(videos, ({ one }) => ({
  article: one(articles, { fields: [videos.articleId], references: [articles.id] }),
}));

export const webstoriesRelations = relations(webstories, ({ one }) => ({
  article: one(articles, { fields: [webstories.articleId], references: [articles.id] }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorId], references: [users.id] }),
}));

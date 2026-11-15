import {
  boolean,
  index,
  integer,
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
import { users } from "@/lib/db/schema/community";

/**
 * MÍDIA — biblioteca, galerias, vídeos, áudio e Web Stories.
 * O arquivo original NUNCA é substituído nem apagado (seção 41).
 */

export const videoProvider = pgEnum("video_provider", ["youtube", "self", "streaming"]);

export const videoType = pgEnum("video_type", [
  "ao_vivo",
  "reportagem",
  "entrevista",
  "explica",
  "cobertura",
  "programa",
  "curto",
]);

export const audioStatus = pgEnum("audio_status", ["pendente", "processando", "pronto", "erro"]);

export const webstoryStatus = pgEnum("webstory_status", ["rascunho", "revisao", "publicada"]);

export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** URL original da imagem (fonte externa) — nunca descartada. */
    originalUrl: text("original_url"),
    storageKey: text("storage_key"),
    alt: text("alt"),
    caption: text("caption"),
    credit: text("credit"),
    width: integer("width"),
    height: integer("height"),
    mimeType: text("mime_type"),
    hash: text("hash"),
    byteSize: integer("byte_size"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("media_hash_idx").on(t.hash)]
);

export const galleries = pgTable("galleries", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  articleId: uuid("article_id").references((): AnyPgColumn => articles.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const galleryItems = pgTable(
  "gallery_items",
  {
    galleryId: uuid("gallery_id")
      .notNull()
      .references(() => galleries.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    caption: text("caption"),
  },
  (t) => [
    primaryKey({ columns: [t.galleryId, t.mediaId] }),
    index("gallery_items_media_idx").on(t.mediaId),
  ]
);

/** Conexão TV (seção 12) — YouTube, vídeo próprio, streaming e embed autorizado. */
export const videos = pgTable(
  "videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    videoUrl: text("video_url").notNull(),
    embedUrl: text("embed_url"),
    provider: videoProvider("provider").notNull().default("youtube"),
    type: videoType("type").notNull().default("reportagem"),
    thumbnailUrl: text("thumbnail_url"),
    durationSec: integer("duration_sec"),
    articleId: uuid("article_id").references((): AnyPgColumn => articles.id, { onDelete: "set null" }),
    cityId: uuid("city_id"),
    isLive: boolean("is_live").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("videos_type_idx").on(t.type), index("videos_published_idx").on(t.publishedAt)]
);

/** Conexão Áudio — "Ouça esta notícia" (seção 44). Nunca reproduz automaticamente. */
export const audio = pgTable("audio", {
  id: uuid("id").primaryKey().defaultRandom(),
  articleId: uuid("article_id")
    .notNull()
    .references((): AnyPgColumn => articles.id, { onDelete: "cascade" }),
  audioUrl: text("audio_url"),
  durationSec: integer("duration_sec"),
  voice: text("voice"),
  status: audioStatus("status").notNull().default("pendente"),
  generatedAt: timestamp("generated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Web Stories (seção 42) — derivadas da matéria; revisão editorial antes de publicar. */
export const webstories = pgTable(
  "webstories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id").references((): AnyPgColumn => articles.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    status: webstoryStatus("status").notNull().default("rascunho"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("webstories_slug_idx").on(t.slug)]
);

export const webstorySlides = pgTable(
  "webstory_slides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    webstoryId: uuid("webstory_id")
      .notNull()
      .references(() => webstories.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id").references(() => media.id, { onDelete: "set null" }),
    /** URL de imagem do feed externo (migration 0006 — sem linha em media). */
    imageUrl: text("image_url"),
    text: text("text"),
    position: integer("position").notNull().default(0),
    linkUrl: text("link_url"),
  },
  (t) => [index("webstory_slides_story_idx").on(t.webstoryId)]
);

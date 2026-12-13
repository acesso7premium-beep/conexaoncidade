import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { inArray } from "drizzle-orm";
import { authors, categories, cities, neighborhoods, topics } from "@/lib/db/schema/taxonomy";
import { users } from "@/lib/db/schema/community";
import { galleries } from "@/lib/db/schema/media";

/**
 * EDITORIAL — artigos, versões, atualizações, correções, fontes,
 * entidades, locais, eventos, serviços, empregos, ao vivo,
 * redirecionamentos e auditoria.
 */

export const articleStatus = pgEnum("article_status", [
  "rascunho",
  "em_apuracao",
  "em_redacao",
  "em_revisao",
  "aprovada",
  "agendada",
  "publicada",
  "atualizada",
  "arquivada",
  /** PRT 009 — conteúdo republicado (data original preservada em published_at). */
  "republicada",
  /** PRT 009 — conteúdo restaurado do arquivo (janela de exibição própria). */
  "restaurada",
  /** PRT 009 — retirado de circulação temporariamente, sem exclusão. */
  "pausada",
  /** PRT 009 — ciclo encerrado, fora da circulação pública. */
  "encerrada",
]);

/**
 * NATUREZA EDITORIAL (PRT 015 · MÓDULO B) — decidida ANTES de qualquer
 * publicação (classifier: lib/editorial/classify-nature.ts).
 * publicacao_administrativa NUNCA entra no feed automaticamente.
 */
export const editorialNature = pgEnum("editorial_nature", [
  "noticia_jornalistica",
  "publicacao_administrativa",
  "oportunidade",
  "revisao_editorial",
]);

export const articleDestaque = pgEnum("article_destaque", [
  "none",
  "home",
  "featured",
  "urgent",
]);

export const sourceType = pgEnum("source_type", ["rss", "atom", "html", "api"]);

export const livePriority = pgEnum("live_priority", ["info", "aviso", "critico"]);

/** Política de publicação por fonte (seções 43-48 do Notícias AI). */
export const publicationMode = pgEnum("publication_mode", [
  "manual",
  "supervisionada",
  "autoaprovada",
]);

export const queueEntryType = pgEnum("queue_entry_type", [
  "manual",
  "ai_texto",
  "url",
  "lote",
  "json",
  "radar",
]);

export const queueStatus = pgEnum("queue_status", [
  "nova",
  "capturando",
  "processando",
  "auditando",
  "aguardando_revisao",
  "bloqueada",
  "aprovada",
  "autoaprovada",
  "agendada",
  "publicada",
  "erro",
  "ignorada",
]);

export const importJobKind = pgEnum("import_job_kind", ["url", "lote", "json", "texto"]);

/**
 * AGENDAMENTOS EDITORIAIS (PRT 024 FASE E) — ciclo do executor:
 * agendado → publicando (claim) → publicado | falhou; cancelado encerra.
 * "rascunho/em revisão/aprovado" do fluxo pertencem ao status do ARTIGO
 * (workflow nativo canTransition) — o agendamento começa em "agendado".
 */
export const scheduleStatus = pgEnum("schedule_status", [
  "agendado",
  "publicando",
  "publicado",
  "falhou",
  "cancelado",
]);

export const importItemStatus = pgEnum("import_item_status", [
  "aguardando",
  "processando",
  "extraida",
  "auditada",
  "aprovada",
  "erro",
]);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    authorId: uuid("author_id").references(() => authors.id, { onDelete: "set null" }),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id, {
      onDelete: "set null",
    }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    sourceId: uuid("source_id").references((): AnyPgColumn => sources.id, {
      onDelete: "set null",
    }),

    title: text("title").notNull(),
    slug: text("slug").notNull(),
    chapeu: text("chapeu"),
    subtitle: text("subtitulo"),
    /** EM RESUMO — 3 a 5 pontos factuais; conteúdo separado, nunca substitui a matéria. */
    summaryPoints: jsonb("summary_points").$type<string[]>(),
    /** HTML editorial sanitizado (seção 15) — nunca alterado na renderização. */
    content: text("content"),
    fonte: text("fonte"),
    originalUrl: text("original_url"),

    imageHero: text("image_hero"),
    imageOg: text("image_og"),
    imageCard: text("image_card"),
    imageAlt: text("image_alt"),
    imageCredit: text("image_credit"),
    galleryId: uuid("gallery_id").references(() => galleries.id, { onDelete: "set null" }),

    seoMetaTitle: text("seo_meta_titulo"),
    seoMetaDescription: text("seo_meta_descricao"),
    destaque: articleDestaque("destaque").notNull().default("none"),
    generateWebStory: boolean("generate_web_story").notNull().default(false),
    /** Sobrescrita por notícia da distribuição (migration 0006) — {canal: modo}. */
    distributionOverrides: jsonb("distribution_overrides").$type<Record<string, string>>(),

    status: articleStatus("status").notNull().default("rascunho"),
    /** Data original da fonte (seção 32) — nunca substituída pela data técnica. */
    originalPublishedAt: timestamp("original_published_at", { withTimezone: true }),
    /** Galeria da matéria (formato JSON editorial: imagem.galeria). */
    galleryImages: jsonb("gallery_images").$type<{ url: string; alt?: string | null; credit?: string | null }[]>(),
    /** Identidade do artigo canônico (Conexão News FASE 2, migration 0007) —
     *  fonte externa (ex.: "portalbsf") e id imutável do artigo de origem. */
    sourceSystem: text("source_system"),
    sourceArticleId: text("source_article_id"),
    /** Natureza editorial (MÓDULO B) — decidida no gate de importação;
     *  NULL = histórica/anterior à classificação (permanece no feed). */
    nature: editorialNature("nature"),
    /** Motivo da classificação (registro obrigatório para correção manual). */
    natureReason: text("nature_reason"),
    /** SERVIÇO da notícia (seção 17): data, horário, local, endereço, preço, inscrição, prazo, telefone, WhatsApp, site. */
    serviceInfo: jsonb("service_info").$type<Record<string, string>>(),
    latitude: numeric("latitude"),
    longitude: numeric("longitude"),

    viewsCount: integer("views_count").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /**
     * PRT 009 — datas independentes (FASE C.1). publishedAt = data ORIGINAL
     * da publicação (nunca sobrescrita automaticamente em republicação);
     * republishedAt = última republicação; display_* = janela de exibição
     * (displayEndsAt NULL com displayStartsAt preenchido = sem prazo);
     * archivedAt/restoredAt = ciclo de arquivamento/restauração.
     */
    republishedAt: timestamp("republished_at", { withTimezone: true }),
    displayStartsAt: timestamp("display_starts_at", { withTimezone: true }),
    displayEndsAt: timestamp("display_ends_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    restoredAt: timestamp("restored_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),

    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("articles_slug_idx").on(t.slug),
    index("articles_status_published_idx").on(t.status, t.publishedAt),
    index("articles_nature_idx").on(t.nature),
    index("articles_city_idx").on(t.cityId),
    index("articles_category_idx").on(t.categoryId),
    index("articles_topic_idx").on(t.topicId),
    index("articles_author_idx").on(t.authorId),
    index("articles_display_idx").on(t.status, t.displayStartsAt, t.displayEndsAt),
  ]
);

/** Versionamento — nenhuma alteração relevante destrói versão anterior (seção 35). */
export const articleVersions = pgTable(
  "article_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    content: text("content"),
    metadata: jsonb("metadata"),
    editorId: uuid("editor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("article_versions_article_version_idx").on(t.articleId, t.version)]
);

/** Atualizações de notícia publicada ("Atualizada às..."). */
export const articleUpdates = pgTable(
  "article_updates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    note: text("note").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("article_updates_article_idx").on(t.articleId)]
);

/** Correções jornalísticas (seção 36) — texto anterior, corrigido, motivo e responsável. */
export const corrections = pgTable(
  "corrections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    originalText: text("original_text").notNull(),
    correctedText: text("corrected_text").notNull(),
    reason: text("reason"),
    isPublic: boolean("is_public").notNull().default(true),
    madeBy: uuid("made_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("corrections_article_idx").on(t.articleId)]
);

/** Fontes do Radar Conexão (seção 37) — RSS, Atom, HTML e API. */
export const sources = pgTable(
  "sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    type: sourceType("type").notNull().default("rss"),
    isActive: boolean("is_active").notNull().default(true),
    frequencyMinutes: integer("frequency_minutes").notNull().default(15),
    /** Política de publicação: manual | supervisionada | autoaprovada (seções 43-48). */
    publicationMode: publicationMode("publication_mode").notNull().default("manual"),
    domain: text("domain"),
    mainUrl: text("main_url"),
    newsUrl: text("news_url"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    responseTimeMs: integer("response_time_ms"),
    lastError: text("last_error"),
    config: jsonb("config"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sources_active_idx").on(t.isActive)]
);

/**
 * SNAPSHOT DA FONTE (seção 19 do Notícias AI) — registro do conteúdo
 * capturado no momento da importação, para auditoria, comparação,
 * detecção de alterações e rastreabilidade. Nunca é publicado como
 * notícia.
 */
export const articleSnapshots = pgTable(
  "article_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
    radarItemId: uuid("radar_item_id").references(() => radarItems.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
    title: text("title"),
    originalPublishedAt: timestamp("original_published_at", { withTimezone: true }),
    /** Representação textual do conteúdo capturado (para auditoria interna). */
    htmlText: text("html_text"),
    contentHash: text("content_hash"),
    metadata: jsonb("metadata"),
    images: jsonb("images").$type<{ url: string; alt?: string | null; credit?: string | null }[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("snapshots_url_hash_idx").on(t.url, t.contentHash),
    index("snapshots_source_idx").on(t.sourceId),
  ]
);

/**
 * FILA EDITORIAL (seções 33/34) — TUDO converge aqui: manual, texto IA,
 * URL, lote, JSON e radar. Status claros + auditoria anexada.
 */
export const editorialQueue = pgTable(
  "editorial_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryType: queueEntryType("entry_type").notNull().default("manual"),
    status: queueStatus("status").notNull().default("nova"),
    sourceId: uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
    snapshotId: uuid("snapshot_id").references(() => articleSnapshots.id, { onDelete: "set null" }),
    radarItemId: uuid("radar_item_id").references(() => radarItems.id, { onDelete: "set null" }),
    articleId: uuid("article_id").references(() => articles.id, { onDelete: "set null" }),
    title: text("title"),
    url: text("url"),
    /** Tipo detectado automaticamente (URL/LOTE/JSON/TEXTO — seção 17). */
    detectedType: text("detected_type"),
    /** Versão normalizada pronta para publicação (padrão Conexão). */
    normalizedInput: jsonb("normalized_input"),
    auditResult: jsonb("audit_result"),
    errors: jsonb("errors").$type<{ field: string; message: string }[]>(),
    inputHash: text("input_hash"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("queue_status_idx").on(t.status, t.createdAt),
    index("queue_source_idx").on(t.sourceId),
  ]
);

/**
 * AGENDAMENTOS EDITORIAIS (PRT 024 FASE E) — estado do executor.
 * Regras: instante em UTC + fuso solicitado preservado (padrão
 * America/Sao_Paulo); claim atômico de concorrência; no máximo UM
 * agendamento ativo por artigo (índice único parcial); histórico
 * preservado (reagendar cancela o anterior e cria novo).
 */
export const scheduledPublications = pgTable(
  "scheduled_publications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    /** Instante agendado (UTC) — nunca publica antes deste horário. */
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    /** Fuso solicitado pelo operador (auditoria) — padrão America/Sao_Paulo. */
    timezone: text("timezone").notNull().default("America/Sao_Paulo"),
    status: scheduleStatus("status").notNull().default("agendado"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    /** Lock de concorrência — preenchido no claim; stale volta a agendado. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** Instante do desfecho (publicado/falhou/cancelado). */
    executedAt: timestamp("executed_at", { withTimezone: true }),
    /** Motivo curto do desfecho (cancelamento, substituição, caminho). */
    outcomeNote: text("outcome_note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Garantia no banco: no máximo um agendamento ATIVO por artigo.
    uniqueIndex("scheduled_publications_active_article_idx")
      .on(t.articleId)
      .where(inArray(t.status, ["agendado", "publicando"])),
    index("scheduled_publications_due_idx").on(t.status, t.scheduledAt),
    index("scheduled_publications_article_idx").on(t.articleId),
  ]
);

/** JOBS de importação (seções 21/59) — processamento assíncrono por lote. */
export const importJobs = pgTable("import_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: importJobKind("kind").notNull().default("lote"),
  status: text("status").notNull().default("processando"),
  total: integer("total").notNull().default(0),
  processed: integer("processed").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Itens de um job — falha isolada, retry individual (seções 22/60). */
export const importItems = pgTable(
  "import_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => importJobs.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    input: text("input").notNull(),
    status: importItemStatus("status").notNull().default("aguardando"),
    queueItemId: uuid("queue_item_id").references(() => editorialQueue.id, {
      onDelete: "set null",
    }),
    error: text("error"),
    retries: integer("retries").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_items_job_idx").on(t.jobId)]
);

export const radarItemStatus = pgEnum("radar_item_status", [
  "novo",
  "analisando",
  "importado",
  "ignorado",
]);

/**
 * INBOX DO RADAR (seções 38/39) — detecções de novas publicações.
 * Nunca publica automaticamente: a redação decide
 * ANALISAR · IMPORTAR · IGNORAR.
 */
export const radarItems = pgTable(
  "radar_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url").notNull(),
    excerpt: text("excerpt"),
    imageUrl: text("image_url"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Hash de título+url — evita duplicar a mesma detecção. */
    contentHash: text("content_hash").notNull(),
    status: radarItemStatus("status").notNull().default("novo"),
    /** Matéria do portal já existente que corresponde (detecção de duplicidade). */
    duplicateOfArticleId: uuid("duplicate_of_article_id").references(() => articles.id, {
      onDelete: "set null",
    }),
    duplicateScore: integer("duplicate_score"),
    importedArticleId: uuid("imported_article_id").references(() => articles.id, {
      onDelete: "set null",
    }),
    payload: jsonb("payload"),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("radar_items_source_hash_idx").on(t.sourceId, t.contentHash),
    index("radar_items_status_idx").on(t.status, t.detectedAt),
  ]
);

/** Entidades — organizações e pessoas mencionadas nas matérias. */
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
  type: text("type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const people = pgTable("people", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Locais estruturados (seção 18) — cidade, região, bairro, logradouro, coordenadas. */
export const locations = pgTable(
  "locations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    type: text("type"),
    address: text("address"),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id, {
      onDelete: "set null",
    }),
    latitude: numeric("latitude"),
    longitude: numeric("longitude"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("locations_city_idx").on(t.cityId)]
);

/** Agenda da semana (seção 28). */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    date: date("date").notNull(),
    timeStart: text("time_start"),
    timeEnd: text("time_end"),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    local: text("local"),
    address: text("address"),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    imageUrl: text("image_url"),
    price: text("price"),
    url: text("url"),
    organizer: text("organizer"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("events_date_idx").on(t.date),
    index("events_city_idx").on(t.cityId),
  ]
);

/** Módulo de serviços cadastráveis (seção 9). */
export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    icon: text("icon"),
    url: text("url"),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    position: integer("position").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("services_slug_idx").on(t.slug)]
);

/** Empregos (seção 29) — módulo estruturado. */
export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    empresa: text("empresa").notNull(),
    cargo: text("cargo").notNull(),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    salary: text("salary"),
    type: text("type"),
    modality: text("modality"),
    description: text("description"),
    requirements: text("requirements"),
    date: date("date"),
    deadline: date("deadline"),
    source: text("source"),
    url: text("url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("jobs_city_idx").on(t.cityId), index("jobs_deadline_idx").on(t.deadline)]
);

/** Conexão Agora (AO VIVO) — atualizações cronológicas (seção 6). */
export const liveUpdates = pgTable(
  "live_updates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    time: timestamp("time", { withTimezone: true }).notNull().defaultNow(),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    local: text("local"),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    url: text("url"),
    imageUrl: text("image_url"),
    priority: livePriority("priority").notNull().default("info"),
    isActive: boolean("is_active").notNull().default(true),
    publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("live_updates_time_idx").on(t.time), index("live_updates_active_idx").on(t.isActive)]
);

/** Redirecionamentos do site antigo — 301 preserva o SEO (seção 50). */
export const redirects = pgTable(
  "redirects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oldUrl: text("old_url").notNull(),
    newUrl: text("new_url").notNull(),
    statusCode: smallint("status_code").notNull().default(301),
    isRegex: boolean("is_regex").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("redirects_old_url_idx").on(t.oldUrl)]
);

/** Trilha de auditoria — quem fez o quê e quando (seções 34 e 61). */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_entity_idx").on(t.entityType, t.entityId), index("audit_logs_created_idx").on(t.createdAt)]
);

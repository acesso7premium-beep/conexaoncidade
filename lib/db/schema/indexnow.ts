import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * PRT 012 — IndexNow (fila/histórico de submissões) e Leads do piloto
 * Volta às Aulas (mínimo de dados, consentimento LGPD obrigatório).
 */

export const indexnowSubmissions = pgTable(
  "indexnow_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    url: text("url").notNull(),
    /** Revisão da URL (idempotência: mesma URL+revisão não reenvia). */
    revision: text("revision").notNull(),
    status: text("status").notNull().default("pendente"),
    responseBody: text("response_body"),
    httpStatus: integer("http_status"),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("indexnow_submissions_url_revision_unique").on(t.url, t.revision),
    index("indexnow_status_idx").on(t.status, t.nextRetryAt),
  ]
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Origem do lead (ex.: "volta-as-aulas-cotia"). */
    origin: text("origin").notNull(),
    /** Tipo: orcamento | parceiro | transporte. */
    kind: text("kind").notNull(),
    name: text("name"),
    /** Contato comercial — consentimento LGPD obrigatório. */
    contact: text("contact"),
    message: text("message"),
    consent: boolean("consent").notNull().default(false),
    status: text("status").notNull().default("novo"),
    /** PRT 020 continuidade D05 — estágio do funil (padrão lead). */
    stage: text("stage").default("lead"),
    attributedTo: uuid("attributed_to"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leads_origin_idx").on(t.origin, t.status)]
);

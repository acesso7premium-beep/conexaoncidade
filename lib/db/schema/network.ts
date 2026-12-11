import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { articles } from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";

/**
 * NETWORK — fundação multi-tenant do Conexão Network (PRT 004 · FASE B).
 *
 * Porta para o portal o núcleo comprovado no `franchise_lab` (PRT 003
 * Franquias Digitais, 8/8 isolamento) e o padrão do ATHUSS-MEDIA
 * (tenant_id obrigatório no backend, 404 anti-enumeração, auditoria),
 * expandido conforme PRT 004 ADENDO 001 (§06–§13):
 *
 * - Entidades: territórios (IBGE), tenants (franquias), papéis RBAC
 *   (18 níveis reconciliados), vínculos usuário×tenant×papel×escopo,
 *   sites (os 4 ativos), marcas editoriais, domínios, instituições,
 *   secretarias, veículos, jornalistas, participantes, afiliados,
 *   distribuição de conteúdo e auditoria.
 * - PRIVACIDADE (§08/§10 — inegociável): identidade pública de
 *   miniportal JAMAIS derivada de dados pessoais; `ownerUserId` e
 *   vínculos de titularidade são PRIVADOS (nunca expostos em API
 *   pública); slugs públicos são gerados aleatoriamente.
 * - Nenhuma relação exclusiva que impeça expansão futura.
 * - Tabelas aditivas; produção NÃO é tocada por esta fase.
 */

export const territoryLevel = pgEnum("territory_level", [
  "pais",
  "estado",
  "regiao",
  "microrregiao",
  "municipio",
  "distrito",
  "bairro",
  "area",
]);

export const tenantStatus = pgEnum("tenant_status", [
  "provisao",
  "homologacao",
  "ativo",
  "suspenso",
  "encerrado",
]);

export const scopeLevel = pgEnum("scope_level", [
  "nacional",
  "estadual",
  "regional",
  "municipal",
  "distrital",
  "bairro",
]);

export const siteKind = pgEnum("site_kind", [
  // Os quatro ativos digitais do participante (§07 do PRT)
  "miniportal",
  "achadinhos",
  "vejai",
  "blog",
]);

export const siteStatus = pgEnum("site_status", [
  "rascunho",
  "ativo",
  "suspenso",
  "arquivado",
]);

export const domainStatus = pgEnum("domain_status", [
  "pendente_verificacao",
  "verificado",
  "ativo",
  "suspenso",
  "expirado",
]);

export const domainKind = pgEnum("domain_kind", [
  "proprio",
  "subdominio",
  "parceiro",
  "regional",
  "tematico",
  "miniportal",
  "franqueado",
]);

export const publisherKind = pgEnum("publisher_kind", [
  "proprio",
  "franqueado",
  "parceiro",
  "hospedado",
  "migrado",
  "miniportal",
  "especializado",
]);

export const institutionStatus = pgEnum("institution_status", [
  "pendente_verificacao",
  "verificado",
  "ativo",
  "suspenso",
]);

export const journalistStatus = pgEnum("journalist_status", [
  "pendente_verificacao",
  "verificado",
  "ativo",
  "suspenso",
]);

/** C1 — status completo de veículo/portal (7 estados). */
export const publisherStatus = pgEnum("publisher_status", [
  "rascunho",
  "pendente_verificacao",
  "em_analise",
  "habilitado",
  "ativo",
  "suspenso",
  "inativo",
]);

/** C3 — tipo institucional. */
export const institutionKind = pgEnum("institution_kind", [
  "prefeitura",
  "secretaria_municipal",
  "orgao_publico",
  "assessoria",
  "empresa",
  "entidade",
  "organizacao",
]);

export const relationStatus = pgEnum("relation_status", ["ativo", "suspenso"]);

/* ── 1. Territórios (hierarquia + IBGE) — do franchise_lab ────────────── */

export const territories = pgTable(
  "territories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id").references((): any => territories.id, {
      onDelete: "set null",
    }),
    ibgeCode: text("ibge_code"),
    level: territoryLevel("level").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("territories_ibge_idx").on(t.ibgeCode),
    uniqueIndex("territories_slug_idx").on(t.slug),
    index("territories_parent_idx").on(t.parentId),
  ]
);

/* ── 2. Papéis RBAC (18 níveis reconciliados) — §09 ───────────────────── */

export const networkRoles = pgTable(
  "network_roles",
  {
    key: text("key").primaryKey(),
    level: integer("level").notNull(),
    name: text("name").notNull(),
    description: text("description"),
  },
  (t) => [uniqueIndex("network_roles_level_idx").on(t.level)]
);

/* ── 3. Tenants (franquias/unidades territoriais) — do franchise_lab ──── */

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: tenantStatus("status").notNull().default("provisao"),
    territoryId: uuid("territory_id")
      .notNull()
      .references(() => territories.id),
    domain: text("domain"),
    branding: jsonb("branding").$type<Record<string, unknown>>().notNull().default({}),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    licenseEndsAt: timestamp("license_ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("tenants_slug_idx").on(t.slug),
    uniqueIndex("tenants_domain_idx").on(t.domain),
    index("tenants_territory_idx").on(t.territoryId),
  ]
);

/** Franquia × territórios autorizados (1..N — sem relação exclusiva). */
export const tenantTerritories = pgTable(
  "tenant_territories",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    territoryId: uuid("territory_id")
      .notNull()
      .references(() => territories.id, { onDelete: "cascade" }),
    exclusivo: boolean("exclusivo").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.territoryId] }),
    index("tenant_territories_territory_idx").on(t.territoryId),
  ]
);

/* ── 4. Vínculo usuário×tenant×papel×escopo (§07) ─────────────────────── */

export const tenantUsers = pgTable(
  "tenant_users",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleKey: text("role_key")
      .notNull()
      .references(() => networkRoles.key),
    scopeLevel: scopeLevel("scope_level").notNull().default("municipal"),
    scopeTerritoryId: uuid("scope_territory_id").references(
      () => territories.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.userId, t.roleKey] }),
    index("tenant_users_user_idx").on(t.userId),
    index("tenant_users_scope_idx").on(t.scopeTerritoryId),
  ]
);

/* ── 5. Sites — os 4 ativos digitais por participante (§07/§11) ───────── */

export const sites = pgTable(
  "sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    publisherId: uuid("publisher_id").references((): any => publishers.id, {
      onDelete: "set null",
    }),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    kind: siteKind("kind").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /**
     * Identidade pública do site (marca, slogan, paleta, categorias,
     * descrição institucional). REGRA §10: NUNCA contém nome pessoal,
     * e-mail, telefone ou qualquer dado do titular — identidade
     * editorial independente.
     */
    publicIdentity: jsonb("public_identity")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: siteStatus("status").notNull().default("rascunho"),
    featureFlags: jsonb("feature_flags")
      .$type<Record<string, boolean>>()
      .notNull()
      .default({}),
    /** D1 — ativação pública exige aceite das regras (versão registrada). */
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    termsVersion: text("terms_version"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("sites_slug_idx").on(t.slug),
    index("sites_tenant_idx").on(t.tenantId),
    index("sites_owner_idx").on(t.ownerUserId),
  ]
);

/* ── 6. Marcas editoriais (§08) — titularidade PRIVADA ────────────────── */

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    slogan: text("slogan"),
    palette: jsonb("palette").$type<Record<string, unknown>>(),
    categories: jsonb("categories").$type<string[]>(),
    description: text("description"),
    /**
     * Titularidade — PRIVADA (nunca exposta em API pública, JSON-LD,
     * sitemap ou HTML público). Vínculo jurídico interno.
     */
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    siteId: uuid("site_id").references(() => sites.id, {
      onDelete: "set null",
    }),
    generatedBy: text("generated_by"),
    status: text("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("brands_slug_idx").on(t.slug),
    index("brands_owner_idx").on(t.ownerUserId),
    index("brands_site_idx").on(t.siteId),
  ]
);

/* ── 7. Domínios (§12) — estados + verificação de titularidade ────────── */

export const domains = pgTable(
  "domains",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    host: text("host").notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    siteId: uuid("site_id").references(() => sites.id, {
      onDelete: "set null",
    }),
    /** Domínio externo de veículo parceiro (§12/§16). */
    publisherId: uuid("publisher_id").references((): any => publishers.id, {
      onDelete: "set null",
    }),
    kind: domainKind("kind").notNull().default("subdominio"),
    status: domainStatus("status").notNull().default("pendente_verificacao"),
    verificationToken: text("verification_token"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("domains_host_idx").on(t.host),
    index("domains_tenant_idx").on(t.tenantId),
    index("domains_site_idx").on(t.siteId),
    index("domains_publisher_idx").on(t.publisherId),
  ]
);

/* ── 8/9. Instituições e secretarias (§13 — preparação Press Hub) ─────── */

export const institutions = pgTable(
  "institutions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    territoryId: uuid("territory_id").references(() => territories.id, {
      onDelete: "set null",
    }),
    status: institutionStatus("status").notNull().default("pendente_verificacao"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    /** C3 — identificação institucional (CNPJ ou equivalente aplicável). */
    cnpj: text("cnpj"),
    tipo: institutionKind("tipo"),
    areaAtuacao: text("area_atuacao"),
    /** Contatos INSTITUCIONAIS (nunca dados pessoais privados de terceiros). */
    contacts: jsonb("contacts").$type<Record<string, string>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("institutions_slug_idx").on(t.slug),
    index("institutions_tenant_idx").on(t.tenantId),
  ]
);

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: text("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("departments_institution_slug_idx").on(t.institutionId, t.slug),
  ]
);

/**
 * Vínculo usuário×instituição/secretaria (representante institucional,
 * secretário autorizado, assessor de imprensa). A secretaria de um órgão
 * NUNCA administra outra instituição — validado por guard de instituição.
 */
export const institutionMembers = pgTable(
  "institution_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "cascade",
    }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleKey: text("role_key")
      .notNull()
      .references(() => networkRoles.key),
    status: text("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("institution_members_unique_idx").on(
      t.institutionId,
      t.departmentId,
      t.userId,
      t.roleKey
    ),
    index("institution_members_user_idx").on(t.userId),
    index("institution_members_institution_idx").on(t.institutionId),
    index("institution_members_department_idx").on(t.departmentId),
  ]
);

/* ── 10. Veículos jornalísticos (§16 — modalidades) ───────────────────── */

export const publishers = pgTable(
  "publishers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    kind: publisherKind("kind").notNull().default("parceiro"),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    externalDomain: text("external_domain"),
    status: publisherStatus("status").notNull().default("ativo"),
    logoUrl: text("logo_url"),
    editorias: jsonb("editorias").$type<string[]>(),
    settings: jsonb("settings").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("publishers_slug_idx").on(t.slug),
    index("publishers_tenant_idx").on(t.tenantId),
  ]
);

/* ── 11. Jornalistas + vínculo com veículos (§15) ─────────────────────── */

export const journalists = pgTable(
  "journalists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Vínculo com o Conexão ID (identidade profissional) — opcional. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    nomeProfissional: text("nome_profissional").notNull(),
    registro: text("registro"),
    bio: text("bio"),
    status: journalistStatus("status").notNull().default("pendente_verificacao"),
    /** C2 — especialidades e editorias de interesse. */
    specialties: jsonb("specialties").$type<string[]>(),
    editorias: jsonb("editorias").$type<string[]>(),
    /** C2 — cobertura: { cityIds: string[], regions: string[] }. */
    coverage: jsonb("coverage").$type<Record<string, string[]>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("journalists_user_idx").on(t.userId),
  ]
);

export const journalistPublishers = pgTable(
  "journalist_publishers",
  {
    journalistId: uuid("journalist_id")
      .notNull()
      .references(() => journalists.id, { onDelete: "cascade" }),
    publisherId: uuid("publisher_id")
      .notNull()
      .references(() => publishers.id, { onDelete: "cascade" }),
    /** Papel do jornalista DENTRO do veículo: jornalista | editor | admin. */
    role: text("role").notNull().default("jornalista"),
    status: relationStatus("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.journalistId, t.publisherId] }),
    index("journalist_publishers_publisher_idx").on(t.publisherId),
  ]
);

/* ── 12. Participantes e afiliados (§23/§24 — preparação) ─────────────── */

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("ativo"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("participants_user_idx").on(t.userId)]
);

export const affiliates = pgTable(
  "affiliates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    program: text("program"),
    status: text("status").notNull().default("pendente"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("affiliates_user_program_idx").on(t.userId, t.program)]
);

/* ── 13. Distribuição de conteúdo (1 artigo × N tenants) — lab ────────── */

export const contentDistributions = pgTable(
  "content_distributions",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    scope: scopeLevel("scope").notNull().default("municipal"),
    exclusivo: boolean("exclusivo").notNull().default(true),
    publicadoEm: timestamp("publicado_em", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.articleId, t.tenantId] }),
    index("content_distributions_tenant_idx").on(t.tenantId),
  ]
);

/* ── 14. Auditoria (append-only; NUNCA grava segredos/PII cru) ────────── */

export const networkAuditEvents = pgTable(
  "network_audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorRole: text("actor_role"),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    resource: text("resource").notNull(),
    resourceId: text("resource_id"),
    action: text("action").notNull(),
    /** Delta SEM segredos — apenas campos de gestão auditáveis. */
    delta: jsonb("delta").$type<Record<string, unknown>>(),
    /** Origem do evento ("web", "worker", "fila") — sem IP cru (LGPD). */
    origin: text("origin"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_events_tenant_idx").on(t.tenantId),
    index("audit_events_resource_idx").on(t.resource, t.resourceId),
    index("audit_events_created_idx").on(t.createdAt),
  ]
);

/**
 * FRANCHISING — FASE F (CONEXAO-NETWORK-FASE-F-R01).
 *
 * Painel Master de Franquias sobre a fundação multi-tenant (FASE B, já
 * em produção via PRT 005): planos parametrizáveis, contratos com
 * mensalidades/royalties CONFIGURÁVEIS (nenhum valor comercial
 * definitivo — regra absoluta do PRT 003 §MODELO-COMERCIAL), reservas
 * de território, exclusividade territorial validada no backend,
 * suspensão/reativação auditadas e indicadores derivados de dados reais.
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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/lib/db/schema/community";
import { tenants, territories } from "@/lib/db/schema/network";

export const contractStatus = pgEnum("contract_status", [
  "rascunho",
  "proposta",
  "assinado",
  "ativo",
  "suspenso",
  "encerrado",
]);

export const reservationStatus = pgEnum("reservation_status", [
  "reservado",
  "liberado",
  "expirado",
]);

/** Planos de franquia — NOMES PROVISÓRIOS e valores PARAMETRIZÁVEIS. */
export const franchisePlans = pgTable(
  "franchise_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    /** Mensalidade em centavos — PARAMETRIZÁVEL (nenhum valor definitivo). */
    mensalidadeCents: integer("mensalidade_cents").notNull(),
    /** Royalty percentual — PARAMETRIZÁVEL (nenhum percentual definitivo). */
    royaltyPercent: numeric("royalty_percent").notNull(),
    modules: jsonb("modules").$type<string[]>(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("franchise_plans_key_idx").on(t.key)]
);

/** Contratos de franquia (ciclo completo, auditado). */
export const franchiseContracts = pgTable(
  "franchise_contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => franchisePlans.id, { onDelete: "restrict" }),
    status: contractStatus("status").notNull().default("rascunho"),
    /** Valores CONTRATADOS (copiados do plano — parametrizáveis). */
    mensalidadeCents: integer("mensalidade_cents").notNull(),
    royaltyPercent: numeric("royalty_percent").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** Metas comerciais configuráveis (ex.: anunciantes/mês). */
    goals: jsonb("goals").$type<Record<string, number>>(),
    /** Versão da COF/documentação jurídica referenciada (validação profissional pendente). */
    cofVersion: text("cof_version"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("franchise_contracts_tenant_idx").on(t.tenantId)]
);

/** Reservas de território (exclusividade validada no backend). */
export const territoryReservations = pgTable(
  "territory_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    territoryId: uuid("territory_id")
      .notNull()
      .references(() => territories.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    requestedByUserId: uuid("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    status: reservationStatus("status").notNull().default("reservado"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("territory_reservations_territory_idx").on(t.territoryId)]
);

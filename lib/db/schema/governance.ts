/**
 * PRT 015 — Governança administrativa (Central de Aprovações/Pendências/
 * Autorizações/Notificações/Decisões). Uma tabela, estados auditados.
 */
import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const governanceItems = pgTable("governance_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  tipo: text("tipo").notNull(),
  titulo: text("titulo").notNull(),
  descricao: text("descricao"),
  modulo: text("modulo").notNull().default("portal"),
  prtOrigem: text("prt_origem"),
  prioridade: text("prioridade").notNull().default("media"),
  estado: text("estado").notNull().default("ABERTA"),
  metadados: jsonb("metadados"),
  decididoPor: text("decidido_por"),
  decididoEm: timestamp("decidido_em", { withTimezone: true }),
  lidaEm: timestamp("lida_em", { withTimezone: true }),
  validoAte: timestamp("valido_ate", { withTimezone: true }),
  escopo: text("escopo"),
  consumidaEm: timestamp("consumida_em", { withTimezone: true }),
  criadoPor: text("criado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

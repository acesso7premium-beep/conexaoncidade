/**
 * NETWORK — ADS Network multi-tenant (E2 §19).
 *
 * REUSA o motor existente (lib/ads + adCampaigns/adOrders/adEvents —
 * produção 19/19): nenhum motor reconstruído. Adiciona agências,
 * Pedidos de Inserção territoriais (tenant_id/agency_id), isolamento
 * por tenant e relatórios derivados de eventos REAIS.
 *
 * Proibido: impressões artificiais, cliques simulados, comprovantes
 * falsos, campanhas vencidas, publicidade confundida com editorial.
 */
import { and, eq, gte, lte, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  adCampaigns,
  adEvents,
  adOrders,
  advertisers,
} from "@/lib/db/schema/business";
import { agencies } from "@/lib/db/schema/monetization";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantNotFoundError } from "@/lib/network/guards";

export interface CreateInsertionOrderInput {
  advertiserId: string;
  agencyId?: string | null;
  tenantId: string;
  productId?: string | null;
  city?: string | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  notes?: string | null;
}

/** Cria Pedido de Inserção (PI) territorial — reusa ad_orders. */
export async function createInsertionOrder(input: CreateInsertionOrderInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(adOrders)
    .values({
      advertiserId: input.advertiserId,
      productId: input.productId ?? null,
      tenantId: input.tenantId,
      agencyId: input.agencyId ?? null,
      status: "proposta",
      city: input.city ?? null,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      notes: input.notes ?? null,
    })
    .returning({ id: adOrders.id });
  await writeAuditEvent({
    tenantId: input.tenantId,
    resource: "insertion_order",
    resourceId: row.id,
    action: "criado",
    delta: { agencyId: input.agencyId ?? null, city: input.city ?? null },
  });
  return { id: row.id };
}

/** Lista PIs de um tenant (isolamento no backend). */
export async function listInsertionOrders(tenantId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(adOrders).where(eq(adOrders.tenantId, tenantId));
  return rows.map((o) => ({
    id: o.id,
    advertiserId: o.advertiserId,
    agencyId: o.agencyId,
    status: o.status,
    city: o.city,
    startsAt: o.startsAt,
    endsAt: o.endsAt,
    createdAt: o.createdAt,
  }));
}

/** Aprova PI (papel autorizado validado pelo chamador). */
export async function approveInsertionOrder(orderId: string, tenantId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const order = await db.query.adOrders.findFirst({ where: eq(adOrders.id, orderId) });
  if (!order || order.tenantId !== tenantId) throw new TenantNotFoundError();
  await db.update(adOrders).set({ status: "aprovada" }).where(eq(adOrders.id, orderId));
  await writeAuditEvent({
    tenantId,
    resource: "insertion_order",
    resourceId: orderId,
    action: "aprovado",
  });
}

/** Cadastra agência (papel agencia/gestor validado pelo chamador). */
export async function createAgency(input: {
  name: string;
  slug: string;
  tenantId: string;
  cnpj?: string | null;
}): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(agencies)
    .values({ name: input.name, slug: input.slug, tenantId: input.tenantId, cnpj: input.cnpj ?? null, status: "ativo" })
    .returning({ id: agencies.id });
  await writeAuditEvent({
    tenantId: input.tenantId,
    resource: "agency",
    resourceId: row.id,
    action: "criada",
  });
  return { id: row.id };
}

/** Campanhas de um tenant (motor existente, escopo aditivo). */
export async function listTenantCampaigns(tenantId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(adCampaigns).where(eq(adCampaigns.tenantId, tenantId));
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    status: c.status,
    model: c.model,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
  }));
}

/**
 * Relatório de comprovação por tenant/período — derivado de eventos REAIS
 * (adEvents). Nunca inventa impressões/cliques.
 */
export async function adsReport(tenantId: string, from: Date, to: Date): Promise<{
  impressions: number;
  clicks: number;
  invalid: number;
}> {
  const db = getDb();
  if (!db) return { impressions: 0, clicks: 0, invalid: 0 };
  // Eventos do motor existente por campanha do tenant:
  const campanhas = await db.select({ id: adCampaigns.id }).from(adCampaigns).where(eq(adCampaigns.tenantId, tenantId));
  const ids = campanhas.map((c) => c.id);
  if (ids.length === 0) return { impressions: 0, clicks: 0, invalid: 0 };
  const eventos = await db
    .select()
    .from(adEvents)
    .where(
      and(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inArray(adEvents.campaignId as never, ids as never[]),
        gte(adEvents.createdAt, from),
        lte(adEvents.createdAt, to)
      )
    );
  const impressions = eventos.filter((e) => e.eventType === "impression").length;
  const clicks = eventos.filter((e) => e.eventType === "click").length;
  // adEvents não marca validade — antifraude do motor filtra bots antes de gravar.
  const invalid = 0;
  return { impressions, clicks, invalid };
}

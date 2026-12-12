/**
 * NETWORK — Franquias (FASE F §11).
 *
 * Painel Master sobre a fundação multi-tenant: planos e contratos com
 * valores PARAMETRIZÁVEIS (REGRA ABSOLUTA: nenhum preço/royalty/
 * percentual definitivo — exige autorização do operador); exclusividade
 * territorial validada no backend; reservas; suspensão/reativação
 * auditadas; indicadores derivados de dados REAIS.
 */
import { and, count, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  franchiseContracts,
  franchisePlans,
  territoryReservations,
} from "@/lib/db/schema/franchising";
import { tenants, tenantUsers, territories } from "@/lib/db/schema/network";
import { pressReleases } from "@/lib/db/schema/journalistic";
import { participants } from "@/lib/db/schema/network";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantNotFoundError, TenantForbiddenError } from "@/lib/network/guards";

/** Nomes PROVISÓRIOS de planos (PRT 003 MODELO-COMERCIAL — sem valores). */
export const PROVISIONAL_PLAN_NAMES = {
  inicial: "Inicial (provisório)",
  municipal: "Municipal (provisório)",
  regional: "Regional (provisório)",
} as const;

/** Janelas de aviso de vencimento (30/15/7/3/1 dias — PRT 003). */
export const EXPIRY_ALERT_DAYS = [30, 15, 7, 3, 1] as const;

export async function createFranchisePlan(input: {
  key: string;
  name: string;
  mensalidadeCents: number;
  royaltyPercent: number;
  modules?: string[];
}): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(franchisePlans)
    .values({
      key: input.key,
      name: input.name,
      mensalidadeCents: input.mensalidadeCents,
      royaltyPercent: String(input.royaltyPercent),
      modules: input.modules ?? [],
      active: true,
    })
    .returning({ id: franchisePlans.id });
  return { id: row.id };
}

/** Verifica exclusividade: nenhum OUTRO tenant ativo no mesmo território. */
export async function assertTerritoryAvailable(
  territoryId: string,
  excludeTenantId?: string
): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const ocupantes = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(
      and(
        eq(tenants.territoryId, territoryId),
        eq(tenants.status, "ativo"),
        excludeTenantId ? ne(tenants.id, excludeTenantId) : undefined
      )
    );
  if (ocupantes.length > 0) {
    throw new TenantForbiddenError("Território já possui franquia ativa (exclusividade).");
  }
}

export async function createContract(input: {
  tenantId: string;
  planKey: string;
  startsAt?: Date | null;
  endsAt?: Date | null;
  goals?: Record<string, number>;
  cofVersion?: string | null;
}): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, input.tenantId) });
  if (!tenant) throw new TenantNotFoundError();
  const plan = await db.query.franchisePlans.findFirst({
    where: and(eq(franchisePlans.key, input.planKey), eq(franchisePlans.active, true)),
  });
  if (!plan) throw new TenantForbiddenError("Plano indisponível.");
  const [row] = await db
    .insert(franchiseContracts)
    .values({
      tenantId: input.tenantId,
      planId: plan.id,
      status: "proposta",
      mensalidadeCents: plan.mensalidadeCents,
      royaltyPercent: plan.royaltyPercent,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      goals: input.goals ?? null,
      cofVersion: input.cofVersion ?? null,
    })
    .returning({ id: franchiseContracts.id });
  await writeAuditEvent({
    tenantId: input.tenantId,
    resource: "franchise_contract",
    resourceId: row.id,
    action: "proposta",
    delta: { planKey: input.planKey, cofVersion: input.cofVersion ?? null },
  });
  return { id: row.id };
}

/** Assina/ativa contrato: valida exclusividade territorial ANTES. */
export async function activateContract(contractId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const contract = await db.query.franchiseContracts.findFirst({
    where: eq(franchiseContracts.id, contractId),
  });
  if (!contract) throw new TenantNotFoundError();
  if (contract.status !== "proposta" && contract.status !== "assinado") {
    throw new TenantForbiddenError("Contrato não está em estado ativável.");
  }
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, contract.tenantId) });
  if (!tenant) throw new TenantNotFoundError();
  await assertTerritoryAvailable(tenant.territoryId, tenant.id);
  await db
    .update(franchiseContracts)
    .set({ status: "ativo", signedAt: new Date() })
    .where(eq(franchiseContracts.id, contractId));
  await db
    .update(tenants)
    .set({ status: "ativo", licenseEndsAt: contract.endsAt ?? null })
    .where(eq(tenants.id, tenant.id));
  await writeAuditEvent({
    tenantId: tenant.id,
    resource: "franchise_contract",
    resourceId: contractId,
    action: "ativado",
  });
}

/** Suspende franquia (licença) — conteúdo fica invisível (FASE B T6). */
export async function suspendFranchise(tenantId: string, motivo?: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
  if (!tenant) throw new TenantNotFoundError();
  await db.update(tenants).set({ status: "suspenso" }).where(eq(tenants.id, tenantId));
  await writeAuditEvent({
    tenantId,
    resource: "tenant",
    resourceId: tenantId,
    action: "franquia_suspensa",
    delta: { motivo: motivo ?? null },
  });
}

/** Reativa franquia (com exclusividade revalidada). */
export async function reactivateFranchise(tenantId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
  if (!tenant) throw new TenantNotFoundError();
  await assertTerritoryAvailable(tenant.territoryId, tenant.id);
  await db.update(tenants).set({ status: "ativo" }).where(eq(tenants.id, tenantId));
  await writeAuditEvent({
    tenantId,
    resource: "tenant",
    resourceId: tenantId,
    action: "franquia_reativada",
  });
}

/** Reserva temporária de território (expira automaticamente por job). */
export async function reserveTerritory(input: {
  territoryId: string;
  requestedByUserId: string;
  days?: number;
}): Promise<{ id: string; expiresAt: Date }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const ativas = await db
    .select({ id: territoryReservations.id })
    .from(territoryReservations)
    .where(
      and(
        eq(territoryReservations.territoryId, input.territoryId),
        eq(territoryReservations.status, "reservado")
      )
    );
  if (ativas.length > 0) throw new TenantForbiddenError("Território já reservado.");
  const expiresAt = new Date(Date.now() + (input.days ?? 15) * 86_400_000);
  const [row] = await db
    .insert(territoryReservations)
    .values({
      territoryId: input.territoryId,
      requestedByUserId: input.requestedByUserId,
      status: "reservado",
      expiresAt,
    })
    .returning({ id: territoryReservations.id });
  await writeAuditEvent({
    resource: "territory_reservation",
    resourceId: row.id,
    action: "reservado",
    delta: { territoryId: input.territoryId, expiresAt },
  });
  return { id: row.id, expiresAt };
}

/** Expira reservas vencidas (job). */
export async function expireReservations(now: Date = new Date()): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const todas = await db
    .select()
    .from(territoryReservations)
    .where(eq(territoryReservations.status, "reservado"));
  let n = 0;
  for (const r of todas) {
    if (r.expiresAt && r.expiresAt.getTime() <= now.getTime()) {
      await db.update(territoryReservations).set({ status: "expirado" }).where(eq(territoryReservations.id, r.id));
      n++;
    }
  }
  return n;
}

/** Indicadores REAIS por franquia (Painel Master). */
export async function franchiseIndicators(tenantId: string): Promise<Record<string, number>> {
  const db = getDb();
  if (!db) return {};
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
  if (!tenant) return {};
  const [equipe, releases, participantesCount] = await Promise.all([
    db.select({ n: count() }).from(tenantUsers).where(eq(tenantUsers.tenantId, tenantId)),
    db.select({ n: count() }).from(pressReleases).where(eq(pressReleases.territoryId, tenant.territoryId)),
    db.select({ n: count() }).from(participants),
  ]);
  return {
    equipe: Number(equipe[0]?.n ?? 0),
    releasesTerritorio: Number(releases[0]?.n ?? 0),
    participantesRede: Number(participantesCount[0]?.n ?? 0),
  };
}

/**
 * NETWORK FASE F — testes unitários e E2E (franquias).
 * Exclusividade territorial, ciclo de contrato, suspensão/reativação,
 * reservas com expiração, isolamento Cotia×Serra Alta, rollback.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import { seedJournalisticLab } from "@/lib/network/seed-journalistic";
import { tenants } from "@/lib/db/schema/network";
import { franchiseContracts, franchisePlans, territoryReservations } from "@/lib/db/schema/franchising";
import {
  createFranchisePlan,
  createContract,
  activateContract,
  suspendFranchise,
  reactivateFranchise,
  reserveTerritory,
  expireReservations,
  assertTerritoryAvailable,
  franchiseIndicators,
  PROVISIONAL_PLAN_NAMES,
  EXPIRY_ALERT_DAYS,
} from "@/lib/network/franchising";
import { listVisibleArticles } from "@/lib/network/content";
import { TenantForbiddenError } from "@/lib/network/guards";

const hasDb = Boolean(process.env.DATABASE_URL);
const skip = hasDb ? describe : describe.skip;

let tenantAId: string;
let tenantBId: string;
let terCotiaId: string;

describe("FASE F — unit (regras comerciais)", () => {
  it("nomes de planos são PROVISÓRIOS (nenhum valor definitivo)", () => {
    expect(PROVISIONAL_PLAN_NAMES.inicial).toContain("provisório");
    expect(PROVISIONAL_PLAN_NAMES.municipal).toContain("provisório");
    expect(PROVISIONAL_PLAN_NAMES.regional).toContain("provisório");
  });

  it("janelas de aviso de vencimento 30/15/7/3/1 (PRT 003)", () => {
    expect(EXPIRY_ALERT_DAYS).toEqual([30, 15, 7, 3, 1]);
  });
});

skip("FASE F — Franquias (E2E)", () => {
  beforeAll(async () => {
    await seedNetworkLab();
    await seedJournalisticLab();
    const db = getDb()!;
    const a = await db.query.tenants.findFirst({ where: eq(tenants.slug, "cotia") });
    const b = await db.query.tenants.findFirst({ where: eq(tenants.slug, "serra-alta") });
    const ter = await db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "cotia") });
    tenantAId = a!.id;
    tenantBId = b!.id;
    terCotiaId = ter!.id;
  });

  it("F1 — plano parametrizável criado (valores NUNCA definitivos)", async () => {
    const key = `plano-f-${Date.now().toString(36)}`;
    await createFranchisePlan({
      key,
      name: PROVISIONAL_PLAN_NAMES.municipal,
      mensalidadeCents: 0, // placeholder de homologação
      royaltyPercent: 0, // placeholder de homologação
      modules: ["portal", "press-hub", "news-boost"],
    });
    const db = getDb()!;
    const plano = await db.query.franchisePlans.findFirst({ where: eq(franchisePlans.key, key) });
    expect(plano).toBeTruthy();
    expect(plano!.modules).toContain("news-boost");
  });

  it("F2 — exclusividade territorial: ativação bloqueada quando o território já tem franquia ativa", async () => {
    // Tenant A (Cotia) está ATIVO no seed → nova ativação no mesmo território falha.
    await expect(assertTerritoryAvailable(terCotiaId)).rejects.toThrow(TenantForbiddenError);
    // Mas a revalidação excluindo o próprio tenant passa (idempotência):
    await expect(assertTerritoryAvailable(terCotiaId, tenantAId)).resolves.not.toThrow();
  });

  it("F3 — ciclo de contrato: proposta → ativação (com exclusividade) → licença no tenant", async () => {
    const db = getDb()!;
    const planKey = `plano-contrato-${Date.now().toString(36)}`;
    await createFranchisePlan({ key: planKey, name: PROVISIONAL_PLAN_NAMES.inicial, mensalidadeCents: 0, royaltyPercent: 0 });
    const contrato = await createContract({
      tenantId: tenantBId, // Serra Alta (homologacao — território livre)
      planKey,
      endsAt: new Date(Date.now() + 365 * 86_400_000),
      goals: { anunciantes: 5 },
      cofVersion: "cof-homologacao-v1",
    });
    await activateContract(contrato.id);
    const tenantB = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantBId) });
    expect(tenantB!.status).toBe("ativo");
    expect(tenantB!.licenseEndsAt).toBeTruthy();
    const c = await db.query.franchiseContracts.findFirst({ where: eq(franchiseContracts.id, contrato.id) });
    expect(c!.status).toBe("ativo");
    expect(c!.cofVersion).toBe("cof-homologacao-v1");
  });

  it("F4 — suspensão esconde conteúdo; reativação restaura (exclusividade revalidada)", async () => {
    const antes = await listVisibleArticles(tenantBId);
    expect(antes.length).toBeGreaterThan(0);
    await suspendFranchise(tenantBId, "teste-homologacao");
    const durante = await listVisibleArticles(tenantBId);
    expect(durante).toHaveLength(0);
    await reactivateFranchise(tenantBId);
    const depois = await listVisibleArticles(tenantBId);
    expect(depois.length).toBeGreaterThan(0);
  });

  it("F5 — reserva de território: única ativa, expira honestamente", async () => {
    const db = getDb()!;
    const terSerra = await db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "serra-alta") });
    const r1 = await reserveTerritory({
      territoryId: terSerra!.id,
      requestedByUserId: "00000000-0000-4000-8000-0000000000a1",
      days: 1,
    });
    expect(r1.expiresAt.getTime()).toBeGreaterThan(Date.now());
    // Segunda reserva do mesmo território = bloqueada:
    await expect(
      reserveTerritory({ territoryId: terSerra!.id, requestedByUserId: "00000000-0000-4000-8000-0000000000a1" })
    ).rejects.toThrow(TenantForbiddenError);
    // Expiração:
    const n = await expireReservations(new Date(Date.now() + 2 * 86_400_000));
    expect(n).toBeGreaterThanOrEqual(1);
  });

  it("F6 — indicadores REAIS por franquia (equipe/releases no território)", async () => {
    const ind = await franchiseIndicators(tenantAId);
    expect(ind.equipe).toBeGreaterThan(0);
    expect(typeof ind.releasesTerritorio).toBe("number");
  });

  it("F7 — rollback 0016 cobre as tabelas da fase", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sql = readFileSync(resolve(process.cwd(), "drizzle/0016_fase_f_franquias.rollback.sql"), "utf8");
    expect(sql).toContain("territory_reservations");
    expect(sql).toContain("franchise_contracts");
    expect(sql).toContain("franchise_plans");
  });
});

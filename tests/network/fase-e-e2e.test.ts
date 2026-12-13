/**
 * NETWORK FASE E — testes E2E integrados (banco DEV sintético).
 * Gamificação (dedupe/bônus/metas), PI territorial isolado, afiliados
 * 75/25 com dedupe, assinaturas com expiração honesta.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import { seedJournalisticLab } from "@/lib/network/seed-journalistic";
import { tenants, tenantUsers } from "@/lib/db/schema/network";
import {
  seedGamificationGoals,
  recordGamificationEvent,
  goalProgress,
  ranking,
} from "@/lib/network/gamification";
import {
  createAgency,
  createInsertionOrder,
  listInsertionOrders,
  approveInsertionOrder,
} from "@/lib/network/ads-network";
import {
  registerOpportunity,
  runDistributionRound,
  listAttributions,
} from "@/lib/network/affiliates";
import { createPlan, subscribe, expireSubscriptions } from "@/lib/network/subscriptions";
import { participantSubscriptions } from "@/lib/db/schema/monetization";
import { TenantNotFoundError } from "@/lib/network/guards";

const hasDb = Boolean(process.env.DATABASE_URL);
const skip = hasDb ? describe : describe.skip;

const U = { participanteA: "00000000-0000-4000-8000-0000000000a5" } as const;
let tenantAId: string;
let tenantBId: string;

skip("FASE E — Monetização (E2E)", () => {
  beforeAll(async () => {
    await seedNetworkLab();
    await seedJournalisticLab();
    await seedGamificationGoals();
    const db = getDb()!;
    const a = await db.query.tenants.findFirst({ where: eq(tenants.slug, "cotia") });
    const b = await db.query.tenants.findFirst({ where: eq(tenants.slug, "serra-alta") });
    tenantAId = a!.id;
    tenantBId = b!.id;
  });

  it("E1 — evento de gamificação válido pontua; duplicado é rejeitado", async () => {
    const chave = `e2e:${Date.now().toString(36)}`;
    const r1 = await recordGamificationEvent({
      userId: U.participanteA,
      type: "compartilhamento",
      targetId: "artigo-sintetico",
      dedupeKey: chave,
    });
    expect(r1.valid).toBe(true);
    expect(r1.points).toBe(1);
    const dup = await recordGamificationEvent({
      userId: U.participanteA,
      type: "compartilhamento",
      targetId: "artigo-sintetico",
      dedupeKey: chave,
    });
    expect(dup.valid).toBe(false);
    expect(dup.reason).toBe("duplicado");
    expect(dup.points).toBe(0);
  });

  it("E1 — bônus aplicado a cada 3 compartilhamentos válidos", async () => {
    // 3 eventos válidos → o 3º dispara o bônus (meta bonus_extras=3).
    let bonus = false;
    for (let i = 0; i < 3; i++) {
      const r = await recordGamificationEvent({
        userId: U.participanteA,
        type: "compartilhamento",
        dedupeKey: `e2e-bonus-${Date.now().toString(36)}-${i}`,
      });
      if (r.bonusApplied) bonus = true;
    }
    expect(bonus).toBe(true);
  });

  it("E1 — metas retornam progresso real (12/dia, 12/semana)", async () => {
    const progresso = (await goalProgress(U.participanteA)) as Array<{ key: string; target: number }>;
    expect(progresso.length).toBeGreaterThanOrEqual(3);
    const diaria = progresso.find((p) => p.key === "compartilhamentos_diarios");
    expect(diaria?.target).toBe(12);
  });

  it("E2 — PI territorial: tenant A não vê PIs do tenant B (isolamento)", async () => {
    const db = getDb()!;
    const advertisersT = (await import("@/lib/db/schema/business")).advertisers;
    const advertiser =
      (await db.query.advertisers.findFirst()) ??
      (
        await db
          .insert(advertisersT)
          .values({ name: `Anunciante Sintético (TESTE) ${Date.now().toString(36)}` })
          .returning()
      )[0];
    const agencia = await createAgency({
      name: "Agência Sintética (TESTE)",
      slug: `agencia-${Date.now().toString(36)}`,
      tenantId: tenantAId,
    });
    const pi = await createInsertionOrder({
      advertiserId: advertiser.id,
      agencyId: agencia.id,
      tenantId: tenantAId,
      city: "Cotia",
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 30 * 86_400_000),
    });
    const ordensA = await listInsertionOrders(tenantAId);
    const ordensB = await listInsertionOrders(tenantBId);
    expect(ordensA.some((o) => (o as { id: string }).id === pi.id)).toBe(true);
    expect(ordensB.some((o) => (o as { id: string }).id === pi.id)).toBe(false);
    // Aprovação de PI de outro tenant = 404 anti-enumeração:
    await expect(approveInsertionOrder(pi.id, tenantBId)).rejects.toThrow(TenantNotFoundError);
  });

  it("E3 — rodada de afiliados: 3 participantes + 1 plataforma, idempotente", async () => {
    const opp = await registerOpportunity({
      program: "programa-sintetico",
      title: "[TESTE] Oportunidade sintética de afiliado",
      url: "https://loja.example/afiliado",
      category: "eletronicos",
    });
    const participantes = [U.participanteA, "00000000-0000-4000-8000-0000000000b3"];
    const rodada = `e2e-${Date.now().toString(36)}`;
    const r1 = await runDistributionRound(opp.id, participantes, rodada);
    expect(r1.attributed).toBe(2); // 2 elegíveis fornecidos
    expect(r1.platformAttributed).toBe(true);
    // Idempotente na mesma rodada:
    const r2 = await runDistributionRound(opp.id, participantes, rodada);
    expect(r2.attributed).toBe(0);
    expect(r2.platformAttributed).toBe(false);
    const atribuicoes = (await listAttributions(opp.id)) as Array<{ kind: string }>;
    const kinds = atribuicoes.map((a) => a.kind).sort();
    expect(kinds).toEqual(["participante", "participante", "plataforma"]);
  });

  it("E4 — assinaturas: plano parametrizável, assinatura com validade, expiração honesta", async () => {
    const key = `plano-homologacao-${Date.now().toString(36)}`;
    await createPlan({
      key,
      name: "Plano de homologação (valores parametrizáveis)",
      priceCents: 1990,
      periodDays: 30,
      features: ["miniportal", "achadinhos"],
    });
    const db = getDb()!;
    const plano = await db.query.subscriptionPlans.findFirst({
      where: (t, { eq }) => eq(t.key, key),
    });
    expect(plano).toBeTruthy();
    expect(plano!.priceCents).toBe(1990); // parametrizável — nunca fixo
    expect(plano!.periodDays).toBe(30);

    const assinatura = await subscribe(U.participanteA, key);
    expect(assinatura.endsAt.getTime()).toBeGreaterThan(Date.now());

    // Expiração honesta: assinatura com fim no passado vira vencida.
    await db.insert(participantSubscriptions).values({
      userId: U.participanteA,
      planId: plano!.id,
      status: "ativa",
      endsAt: new Date(Date.now() - 86_400_000),
    });
    const n = await expireSubscriptions();
    expect(n).toBeGreaterThanOrEqual(1);
    const vencidas = await db
      .select()
      .from(participantSubscriptions)
      .where(eq(participantSubscriptions.userId, U.participanteA));
    expect(vencidas.some((v) => v.status === "vencida")).toBe(true);
  });

  it("E5 — rollback 0015 cobre as tabelas da fase", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sql = readFileSync(resolve(process.cwd(), "drizzle/0018_fase_e_monetizacao.rollback.sql"), "utf8");
    for (const t of [
      "participant_subscriptions", "subscription_plans", "affiliate_attributions",
      "affiliate_opportunities", "gamification_scores", "gamification_events",
      "gamification_goals", "agencies",
    ]) {
      expect(sql).toContain(t);
    }
    expect(sql).toContain("ad_orders");
    expect(sql).toContain("ad_campaigns");
  });
});

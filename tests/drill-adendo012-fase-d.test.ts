import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { eq, like, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns, advertisers } from "@/lib/db/schema/business";
import { advertiserMemberships } from "@/lib/db/schema/comercial";
import { loadPainelAnunciante } from "@/lib/comercial/janela2/painel-loader";

/**
 * DRILL E2E DEV — ADENDO 012 FASE D (banco ISOLADO, fixtures rotuladas).
 * Exercita o LOADER REAL do painel: vínculo ativo → só campanhas da
 * PRÓPRIA organização; revogação → estado revogada (acesso cortado).
 * Pulado sem DATABASE_URL.
 */

const maybe = process.env.DATABASE_URL ? describe : describe.skip;

maybe("DRILL-DEV AD012 Fase D (banco isolado)", () => {
  const FIX = "FIXTURE-DEV-D12";
  const userId = "00000000-0000-4000-8000-0000000000d1";
  let advA = "";
  let advB = "";
  let campA = "";

  beforeAll(async () => {
    const db = getDb()!;
    const old = await db.query.advertisers.findMany({ where: like(advertisers.name, `${FIX}%`) });
    for (const a of old) {
      await db.delete(advertiserMemberships).where(eq(advertiserMemberships.advertiserId, a.id));
      await db.delete(adCampaigns).where(eq(adCampaigns.advertiserId, a.id));
      await db.delete(advertisers).where(eq(advertisers.id, a.id));
    }
    await db.delete(advertiserMemberships).where(eq(advertiserMemberships.userId, userId));
    const [a1] = await db.insert(advertisers).values({ name: `${FIX}-A` }).returning({ id: advertisers.id });
    const [a2] = await db.insert(advertisers).values({ name: `${FIX}-B` }).returning({ id: advertisers.id });
    advA = a1.id;
    advB = a2.id;
    const [c1] = await db
      .insert(adCampaigns)
      .values({
        name: `${FIX} — Campanha de A`,
        advertiserId: advA,
        status: "rascunho",
        startsAt: new Date("2027-02-01T03:00:00Z"),
        endsAt: new Date("2027-02-28T03:00:00Z"),
      })
      .returning({ id: adCampaigns.id });
    campA = c1.id;
    await db.insert(adCampaigns).values({
      name: `${FIX} — Campanha de B`,
      advertiserId: advB,
      status: "rascunho",
    });
  });

  afterAll(async () => {
    const db = getDb()!;
    await db.delete(advertiserMemberships).where(eq(advertiserMemberships.userId, userId));
    await db.delete(adCampaigns).where(sql`${adCampaigns.advertiserId} IN (${advA}, ${advB})`);
    await db.delete(advertisers).where(sql`${advertisers.id} IN (${advA}, ${advB})`);
  });

  it("A12-T24: vínculo ATIVO mostra SOMENTE campanhas da própria organização", async () => {
    const db = getDb()!;
    await db.insert(advertiserMemberships).values({
      advertiserId: advA,
      userId,
      role: "gestor",
      status: "ativa",
      inviteToken: `drill-${Date.now()}`,
    });
    const painel = await loadPainelAnunciante(db, userId);
    expect(painel.estado).toBe("ativo");
    expect(painel.campanhas.length).toBe(1);
    expect(painel.campanhas[0].nome).toContain("Campanha de A");
    expect(painel.campanhas[0].fase).toBe("FORA_DE_JANELA");
    expect(painel.vinculos[0].papel).toBe("gestor");
  });

  it("A12-T24: REVOGAÇÃO corta o acesso (estado revogada, sem campanhas)", async () => {
    const db = getDb()!;
    await db
      .update(advertiserMemberships)
      .set({ status: "revogada" })
      .where(eq(advertiserMemberships.userId, userId));
    const painel = await loadPainelAnunciante(db, userId);
    expect(painel.estado).toBe("revogada");
    expect(painel.campanhas).toEqual([]);
    expect(painel.aviso).toContain("revogado");
  });

  it("A12-T24: sem vínculo = sem dados (nenhum vazamento cruzado)", async () => {
    const db = getDb()!;
    await db.delete(advertiserMemberships).where(eq(advertiserMemberships.userId, userId));
    const painel = await loadPainelAnunciante(db, userId);
    expect(painel.estado).toBe("sem_vinculo");
    expect(painel.campanhas).toEqual([]);
    expect(painel.metricas).toBeNull();
  });
});

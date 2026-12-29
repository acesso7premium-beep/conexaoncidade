import { describe, expect, it, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adMetricEvents } from "@/lib/db/schema/comercial";
import { classifyMetricEvent } from "@/lib/comercial/janela2/metricas";

/**
 * DRILL E2E DEV — ADENDO 012 FASE C (banco ISOLADO, fixtures rotuladas).
 * Roda SOMENTE com DATABASE_URL de postgres descartável (mesmo fluxo do
 * drill da Fase A); sem DATABASE_URL o arquivo é PULADO.
 */

const maybe = process.env.DATABASE_URL ? describe : describe.skip;

maybe("DRILL-DEV AD012 Fase C (banco isolado)", () => {
  const janWindow = {
    startsAt: new Date("2026-12-31T03:00:00Z"),
    endsAt: new Date("2027-01-31T03:00:00Z"),
    displayStartsAt: new Date("2026-12-29T15:15:31Z"),
  };
  const dedupBase = `drillc-${Date.now()}`;

  it("A12-T20: eventos inseridos com fase classificada no servidor; dedup por chave única", async () => {
    const db = getDb()!;
    const occurredAt = new Date("2027-01-10T12:00:00Z");
    const c = classifyMetricEvent(
      {
        kind: "clique",
        campaignId: "00000000-0000-4000-8000-0000000000c1",
        pieceRef: "peca970",
        slotNumber: 11,
        surface: "redirect",
        device: null,
        citySlug: null,
        source: "portal",
        dedupKey: `${dedupBase}-click`,
        occurredAt,
        isTest: false,
        invalidInteraction: false,
      },
      janWindow
    );
    expect(c.phase).toBe("CONTRATUAL");

    await db.insert(adMetricEvents).values({
      campaignId: "00000000-0000-4000-8000-0000000000c1",
      pieceRef: "peca970",
      slotNumber: 11,
      surface: "redirect",
      kind: c.kind,
      phase: c.phase,
      source: "portal",
      dedupKey: c.dedupKey ?? undefined,
      excluded: c.excluded,
      occurredAt,
    });
    // Segunda inserção com a MESMA chave → ignorada (idempotência real).
    await db
      .insert(adMetricEvents)
      .values({
        campaignId: "00000000-0000-4000-8000-0000000000c1",
        pieceRef: "peca970",
        slotNumber: 11,
        kind: "clique",
        phase: "CONTRATUAL",
        source: "portal",
        dedupKey: `${dedupBase}-click`,
        occurredAt,
      })
      .onConflictDoNothing();

    const rows = await db.query.adMetricEvents.findMany({
      where: eq(adMetricEvents.dedupKey, `${dedupBase}-click`),
    });
    expect(rows.length).toBe(1); // dedup efetivo — nunca somar duplicados
    expect(rows[0].phase).toBe("CONTRATUAL");
    expect(rows[0].excluded).toBe(false);

    // limpeza da fixture
    await db.delete(adMetricEvents).where(eq(adMetricEvents.dedupKey, `${dedupBase}-click`));
  });

  it("A12-T11/T20: cortesia excluída da contagem contratual (fase separada)", async () => {
    const db = getDb()!;
    const cortesia = classifyMetricEvent(
      {
        kind: "clique",
        campaignId: "00000000-0000-4000-8000-0000000000c1",
        pieceRef: null,
        slotNumber: 11,
        surface: "redirect",
        device: null,
        citySlug: null,
        source: "portal",
        dedupKey: `${dedupBase}-cortesia`,
        occurredAt: new Date("2026-12-30T12:00:00Z"),
        isTest: false,
        invalidInteraction: false,
      },
      janWindow
    );
    expect(cortesia.phase).toBe("CORTESIA");
    await db.insert(adMetricEvents).values({
      campaignId: "00000000-0000-4000-8000-0000000000c1",
      slotNumber: 11,
      kind: "clique",
      phase: cortesia.phase,
      source: "portal",
      dedupKey: `${dedupBase}-cortesia`,
      occurredAt: new Date("2026-12-30T12:00:00Z"),
    });
    const rows = await db.query.adMetricEvents.findMany({
      where: eq(adMetricEvents.dedupKey, `${dedupBase}-cortesia`),
    });
    expect(rows[0].phase).toBe("CORTESIA");
    await db.delete(adMetricEvents).where(eq(adMetricEvents.dedupKey, `${dedupBase}-cortesia`));
  });
});

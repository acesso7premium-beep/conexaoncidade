import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq, like, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  adCampaigns,
  adCampaignSlots,
  adCreatives,
  adSlots,
} from "@/lib/db/schema/business";
import { adJobs, adOperationApprovals, adScheduleTrail } from "@/lib/db/schema/comercial";
import {
  applyAgendaAction,
  buildCurrentScope,
  checkAgendaAction,
  listDueScheduleJobs,
} from "@/lib/comercial/janela2/agenda-routes";
import { computeCampaignPhase } from "@/lib/comercial/janela2/agenda";

/**
 * DRILL E2E DEV — ADENDO 012 FASE A (banco ISOLADO, fixtures rotuladas).
 * Executa SOMENTE com DATABASE_URL apontando para postgres descartável:
 *   DATABASE_URL=postgres://... npx vitest run tests/drill-adendo012-fase-a.test.ts
 * Sem DATABASE_URL o arquivo inteiro é PULADO (nunca toca banco real).
 */

const maybe = process.env.DATABASE_URL ? describe : describe.skip;

maybe("DRILL-DEV AD012 Fase A (banco isolado)", () => {
  const FIX = "FIXTURE-DEV-012";
  // UUID sintético válido (coluna approved_by é uuid; sessões reais usam uuid).
  const actor = { userId: "00000000-0000-4000-8000-0000000000f1", role: "proprietario" };
  const now = new Date("2026-12-29T15:00:00Z");
  const futureStart = new Date("2027-02-01T03:00:00Z");
  const futureEnd = new Date("2027-02-28T03:00:00Z");
  let slotId = "";
  let campaignId = "";
  const jobIds: string[] = [];

  beforeAll(async () => {
    const db = getDb();
    expect(db, "DATABASE_URL deve apontar para banco de drill").toBeTruthy();
    if (!db) return;
    // Re-execução segura: remove fixtures anteriores deste drill.
    const old = await db.query.adCampaigns.findMany({
      where: like(adCampaigns.name, `${FIX}%`),
      columns: { id: true },
    });
    for (const c of old) {
      await db.delete(adCreatives).where(eq(adCreatives.campaignId, c.id));
      await db.delete(adCampaignSlots).where(eq(adCampaignSlots.campaignId, c.id));
      await db.delete(adScheduleTrail).where(eq(adScheduleTrail.campaignId, c.id));
      await db.delete(adJobs).where(sql`${adJobs.payload}->>'campaignId' = ${c.id}`);
      await db.delete(adOperationApprovals).where(sql`${adOperationApprovals.scope}->>'campaignId' = ${c.id}`);
      await db.delete(adCampaigns).where(eq(adCampaigns.id, c.id));
    }
    await db.delete(adSlots).where(eq(adSlots.code, "fixture-slot-012"));

    const [slot] = await db
      .insert(adSlots)
      .values({ code: "fixture-slot-012", number: 99, name: "Fixture 012", pageType: "home" })
      .returning({ id: adSlots.id });
    slotId = slot?.id ?? "";
    const [camp] = await db
      .insert(adCampaigns)
      .values({
        name: `${FIX} — Campanha de Drill`,
        advertiser: "Fixture Anunciante",
        status: "rascunho",
        startsAt: new Date("2027-02-01T03:00:00Z"),
        endsAt: new Date("2027-02-28T03:00:00Z"),
        urlTarget: "https://exemplo.drill/",
        isActive: true,
      })
      .returning({ id: adCampaigns.id });
    campaignId = camp?.id ?? "";
    await db.insert(adCampaignSlots).values({ campaignId, slotId }).onConflictDoNothing();
    await db.insert(adCreatives).values({
      campaignId,
      name: "fixture-970x250",
      type: "banner",
      viewport: "all",
      width: 970,
      height: 250,
      fileUrl: "/fixtures/012/970x250.png",
      active: true,
    });
  });

  afterAll(async () => {
    const db = getDb();
    if (!db || !campaignId) return;
    await db.delete(adCreatives).where(eq(adCreatives.campaignId, campaignId));
    await db.delete(adCampaignSlots).where(eq(adCampaignSlots.campaignId, campaignId));
    await db.delete(adScheduleTrail).where(eq(adScheduleTrail.campaignId, campaignId));
    await db.delete(adJobs).where(sql`${adJobs.payload}->>'campaignId' = ${campaignId}`);
    await db.delete(adOperationApprovals).where(sql`${adOperationApprovals.scope}->>'campaignId' = ${campaignId}`);
    await db.delete(adCampaigns).where(eq(adCampaigns.id, campaignId));
    await db.delete(adSlots).where(eq(adSlots.id, slotId));
  });

  it("A12-T04: pré-check de agendar passa com escopo íntegro e hash da revisão", async () => {
    const db = getDb()!;
    const scope = await buildCurrentScope(db, campaignId);
    expect(scope).toBeTruthy();
    const check = await checkAgendaAction(db, {
      campaignId,
      action: "agendar",
      displayStartsAt: futureStart,
      displayEndsAt: futureEnd,
      scopeHash: scope?.hash ?? null,
      now,
    });
    expect(check.ok).toBe(true);
  });

  it("A12-T06: agendamento no passado é recusado (sem retrodatação)", async () => {
    const db = getDb()!;
    const check = await checkAgendaAction(db, {
      campaignId,
      action: "agendar",
      displayStartsAt: new Date("2026-12-29T14:00:00Z"),
      displayEndsAt: futureEnd,
      now,
    });
    expect(check.ok).toBe(false);
    expect(check.reason).toBe("agendamento_nao_retroage");
  });

  it("A12-T02/T05: aplicar agendamento cria job+aprovação+trilha e status agendada", async () => {
    const db = getDb()!;
    const scope = await buildCurrentScope(db, campaignId);
    const result = await applyAgendaAction({
      campaignId,
      action: "agendar",
      actor,
      displayStartsAt: futureStart,
      displayEndsAt: futureEnd,
      scopeHash: scope?.hash ?? null,
      now,
    });
    expect(result.ok).toBe(true);
    expect(result.jobId).toBeTruthy();
    expect(result.approvalId).toBeTruthy();
    expect(result.trailId).toBeTruthy();
    jobIds.push(result.jobId!);

    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    expect(camp?.status).toBe("agendada");
    expect(camp?.scheduleJobId).toBe(result.jobId);
    expect(camp?.scheduleHash).toBe(scope?.hash);

    const job = await db.query.adJobs.findFirst({ where: eq(adJobs.id, result.jobId!) });
    expect(job?.status).toBe("APROVADA");
    const approval = await db.query.adOperationApprovals.findFirst({
      where: eq(adOperationApprovals.jobId, result.jobId!),
    });
    expect(approval?.status).toBe("APROVADA");
    expect(approval?.artifactHash).toBe(scope?.hash);
  });

  it("A12-T04/T06: reagendar já agendada bloqueia; retomar de agendada bloqueia", async () => {
    const db = getDb()!;
    const r1 = await applyAgendaAction({ campaignId, action: "agendar", actor, displayStartsAt: futureStart, displayEndsAt: futureEnd, now });
    expect(r1.reason).toBe("ja_agendada");
    const r2 = await applyAgendaAction({ campaignId, action: "retomar", actor, now });
    expect(r2.reason).toBe("somente_pausada_retoma");
    // Job sempre nasce com aprovação vinculada (nunca job sem aprovação).
    const orphan = await db.query.adJobs.findMany({
      where: and(eq(adJobs.kind, "aplicar_agendamento"), sql`${adJobs.payload}->>'campaignId' = ${campaignId}`),
    });
    expect(orphan.length).toBe(1);
    const linked = await db.query.adOperationApprovals.findMany({
      where: eq(adOperationApprovals.jobId, orphan[0].id),
    });
    expect(linked.length).toBe(1);
  });

  it("A12-T07: pausar revoga job e aprovação pendentes e marca pausedAt", async () => {
    const db = getDb()!;
    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    const result = await applyAgendaAction({ campaignId, action: "pausar", actor, now });
    expect(result.ok).toBe(true);

    const job = await db.query.adJobs.findFirst({ where: eq(adJobs.id, camp!.scheduleJobId!) });
    expect(job?.status).toBe("CANCELADA");
    const approval = await db.query.adOperationApprovals.findFirst({
      where: eq(adOperationApprovals.jobId, camp!.scheduleJobId!),
    });
    expect(approval?.status).toBe("REVOGADA");
    const after = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    expect(after?.status).toBe("pausada");
    expect(after?.pausedAt).toBeTruthy();
  });

  it("A12-T07: retomar de pausada com janela restante válida volta a agendada (exibição futura)", async () => {
    const db = getDb()!;
    const result = await applyAgendaAction({ campaignId, action: "retomar", actor, now });
    expect(result.ok).toBe(true);
    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    expect(camp?.status).toBe("agendada");
    expect(camp?.pausedAt).toBeNull();
  });

  it("A12-T09: drift de escopo bloqueia confirmação com hash antigo", async () => {
    const db = getDb()!;
    const oldScope = await buildCurrentScope(db, campaignId);
    const creative = await db.query.adCreatives.findFirst({
      where: eq(adCreatives.campaignId, campaignId),
    });
    await db.update(adCreatives)
      .set({ fileUrl: "/fixtures/012/970x250-v2.png" })
      .where(eq(adCreatives.id, creative!.id));

    const check = await checkAgendaAction(db, {
      campaignId,
      action: "publicar_agora",
      scopeHash: oldScope?.hash ?? null,
      now,
    });
    expect(check.ok).toBe(false);
    expect(check.reason).toBe("escopo_alterado_desde_revisao");
    await db.update(adCreatives)
      .set({ fileUrl: "/fixtures/012/970x250.png" })
      .where(eq(adCreatives.id, creative!.id));
  });

  it("A12-T02: publicar_agora ativa imediatamente com trilha executada", async () => {
    const db = getDb()!;
    const scope = await buildCurrentScope(db, campaignId);
    const result = await applyAgendaAction({
      campaignId,
      action: "publicar_agora",
      actor,
      displayEndsAt: new Date("2027-03-31T03:00:00Z"),
      scopeHash: scope?.hash ?? null,
      now,
    });
    expect(result.ok).toBe(true);
    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    expect(camp?.status).toBe("ativa");
    expect(camp?.displayStartsAt?.getTime()).toBe(now.getTime());
  });

  it("A12-T04: encerrar preserva snapshot na trilha (congelamento) e marca closedAt", async () => {
    const db = getDb()!;
    const result = await applyAgendaAction({
      campaignId,
      action: "encerrar",
      actor,
      reason: "fim de drill",
      now,
    });
    expect(result.ok).toBe(true);
    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.id, campaignId) });
    expect(camp?.status).toBe("encerrada");
    expect(camp?.closedAt).toBeTruthy();
    expect(camp?.closedReason).toBe("fim de drill");
    const trails = await db.query.adScheduleTrail.findMany({
      where: eq(adScheduleTrail.campaignId, campaignId),
    });
    const encerramento = trails.find((t) => t.action === "encerrar");
    expect(encerramento?.scopeSnapshot).toBeTruthy();
    expect(encerramento?.scopeHash).toBeTruthy();
    expect(encerramento?.executedAt).toBeTruthy();
    // Trilha imutável: uma linha por decisão, em ordem.
    const actions = trails.map((t) => t.action);
    expect(actions).toEqual([
      "agendar",
      "pausar",
      "retomar",
      "publicar_agora",
      "encerrar",
    ]);
  });

  it("A12-T05/T08: jobs devidos listados apenas no horário (futuro fica de fora)", async () => {
    const db = getDb()!;
    const scope = await buildCurrentScope(db, campaignId);
    const [dueJob] = await db
      .insert(adJobs)
      .values({
        kind: "aplicar_agendamento",
        status: "APROVADA",
        payload: {
          campaignId,
          artifactHash: scope?.hash,
          scopeHash: scope?.hash,
          scheduledFor: "2026-12-29T14:00:00Z",
          action: "ativar",
        },
      })
      .returning({ id: adJobs.id });
    const [futureJob] = await db
      .insert(adJobs)
      .values({
        kind: "aplicar_agendamento",
        status: "APROVADA",
        payload: {
          campaignId,
          artifactHash: scope?.hash,
          scopeHash: scope?.hash,
          scheduledFor: "2030-01-01T00:00:00Z",
          action: "ativar",
        },
      })
      .returning({ id: adJobs.id });
    jobIds.push(dueJob!.id, futureJob!.id);

    const due = await listDueScheduleJobs(db, now);
    const ids = new Set(due.map((j) => j.id));
    expect(ids.has(dueJob!.id)).toBe(true);
    expect(ids.has(futureJob!.id)).toBe(false);
    await db.delete(adJobs).where(and(eq(adJobs.id, dueJob!.id)));
    await db.delete(adJobs).where(and(eq(adJobs.id, futureJob!.id)));
  });

  it("A12-T11: fases da réplica jan2027 classificadas por timestamp real", async () => {
    const base = {
      startsAt: new Date("2026-12-31T03:00:00Z"),
      endsAt: new Date("2027-01-31T03:00:00Z"),
      displayStartsAt: new Date("2026-12-29T15:15:31Z"),
    };
    expect(computeCampaignPhase({ ...base, now: new Date("2026-12-30T12:00:00Z") })).toBe("CORTESIA");
    expect(computeCampaignPhase({ ...base, now: new Date("2026-12-31T03:00:00Z") })).toBe("CONTRATUAL");
    expect(computeCampaignPhase({ ...base, now: new Date("2027-01-31T03:00:00Z") })).toBe("HISTORICA");
  });
});

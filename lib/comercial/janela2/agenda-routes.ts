/**
 * PRT 020 ADENDO 012 — FASE A: SERVIÇO TRANSACIONAL DE AGENDAMENTO.
 * Regras (A.2): serialização concorrente por campanha (advisory lock),
 * snapshot imutável com hash, aprovação vinculada ao job (nunca job sem
 * aprovação), trilha imutável, sem retrodatação, conflito por capacidade
 * registrado (capacidade NULL = sob consulta, não bloqueia).
 * Ambiente: "dev" até release autorizado (flag de produção OFF).
 */

import { and, eq, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db";
import {
  adCampaignSlots,
  adCampaigns,
  adCreatives,
  adSlots,
} from "@/lib/db/schema/business";
import {
  adJobs,
  adOperationApprovals,
  adScheduleTrail,
  adSlotConfigs,
} from "@/lib/db/schema/comercial";
import {
  actionAllowed,
  canonicalScopeSnapshot,
  computeCampaignPhase,
  scopeSnapshotHash,
  slotConflictSummary,
  validateScheduleWindow,
  windowsOverlap,
  type AgendaAction,
  type CampaignScopeSnapshot,
  type SlotOccupancy,
  type SnapshotCreative,
  type SnapshotSlot,
} from "@/lib/comercial/janela2/agenda";

export interface ActorInfo {
  userId: string;
  role: string;
}

export interface AgendaActionResult {
  ok: boolean;
  reason: string;
  trailId?: string;
  jobId?: string;
  approvalId?: string;
  phase?: string;
}

export interface AgendaActionInput {
  campaignId: string;
  action: AgendaAction;
  actor: ActorInfo;
  /** Ações agendar: janela de exibição em UTC (ISO com offset). */
  displayStartsAt?: Date | null;
  displayEndsAt?: Date | null;
  /** Hash do snapshot exibido na revisão — revalidado contra o banco. */
  scopeHash?: string | null;
  reason?: string | null;
  environment?: string;
  now?: Date;
}

/** Snapshot ATUAL do escopo (lido do banco no momento da decisão). */
export async function buildCurrentScope(
  db: Db,
  campaignId: string
): Promise<{ snapshot: CampaignScopeSnapshot; hash: string } | null> {
  const campaign = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, campaignId),
  });
  if (!campaign) return null;

  const [links, creatives] = await Promise.all([
    db
      .select({ slotId: adCampaignSlots.slotId, number: adSlots.number, code: adSlots.code })
      .from(adCampaignSlots)
      .innerJoin(adSlots, eq(adSlots.id, adCampaignSlots.slotId))
      .where(eq(adCampaignSlots.campaignId, campaignId)),
    db
      .select({
        creativeId: adCreatives.id,
        name: adCreatives.name,
        type: adCreatives.type,
        viewport: adCreatives.viewport,
        width: adCreatives.width,
        height: adCreatives.height,
        fileUrl: adCreatives.fileUrl,
        active: adCreatives.active,
      })
      .from(adCreatives)
      .where(eq(adCreatives.campaignId, campaignId)),
  ]);

  const snapshot = canonicalScopeSnapshot({
    campaignId,
    period: {
      startsAt: campaign.startsAt ? campaign.startsAt.toISOString() : null,
      endsAt: campaign.endsAt ? campaign.endsAt.toISOString() : null,
      displayStartsAt: campaign.displayStartsAt ? campaign.displayStartsAt.toISOString() : null,
      displayEndsAt: campaign.displayEndsAt ? campaign.displayEndsAt.toISOString() : null,
    },
    slots: links.map(
      (l): SnapshotSlot => ({ slotId: l.slotId, number: l.number, code: l.code })
    ),
    creatives: creatives.map(
      (c): SnapshotCreative => ({
        creativeId: c.creativeId,
        name: c.name,
        type: c.type,
        viewport: c.viewport,
        width: c.width,
        height: c.height,
        fileUrl: c.fileUrl,
        active: c.active,
      })
    ),
    link: {
      urlTarget: campaign.urlTarget,
      whatsapp: campaign.whatsapp,
      utm: campaign.utm,
    },
  });
  return { snapshot, hash: scopeSnapshotHash(snapshot) };
}

/** Ocupação por slot: campanhas veiculáveis com janela sobreposta (exclui a própria). */
export async function fetchSlotOccupancy(
  db: Db,
  campaignId: string,
  windowStart: Date | null,
  windowEnd: Date | null
): Promise<SlotOccupancy[]> {
  const links = await db
    .select({ slotId: adCampaignSlots.slotId, number: adSlots.number, name: adSlots.name })
    .from(adCampaignSlots)
    .innerJoin(adSlots, eq(adSlots.id, adCampaignSlots.slotId))
    .where(eq(adCampaignSlots.campaignId, campaignId));
  if (links.length === 0) return [];

  const slotIds = links.map((l) => l.slotId);
  const [configs, rivals] = await Promise.all([
    db.select({ slotId: adSlotConfigs.slotId, capacity: adSlotConfigs.capacity })
      .from(adSlotConfigs)
      .where(inArray(adSlotConfigs.slotId, slotIds)),
    db
      .select({
        slotId: adCampaignSlots.slotId,
        name: adCampaigns.name,
        startsAt: adCampaigns.startsAt,
        endsAt: adCampaigns.endsAt,
        displayStartsAt: adCampaigns.displayStartsAt,
        displayEndsAt: adCampaigns.displayEndsAt,
      })
      .from(adCampaignSlots)
      .innerJoin(adCampaigns, eq(adCampaigns.id, adCampaignSlots.campaignId))
      .where(
        and(
          inArray(adCampaignSlots.slotId, slotIds),
          ne(adCampaigns.id, campaignId),
          inArray(adCampaigns.status, ["ativa", "restaurada", "agendada"])
        )
      ),
  ]);

  const capBySlot = new Map(configs.map((c) => [c.slotId, c.capacity]));
  return links.map((l) => {
    const overlap = rivals.filter((r) => {
      if (r.slotId !== l.slotId) return false;
      return windowsOverlap(
        r.displayStartsAt ?? r.startsAt,
        r.displayStartsAt ? r.displayEndsAt : r.endsAt,
        windowStart,
        windowEnd
      );
    });
    return {
      slotNumber: l.number,
      slotName: l.name,
      capacity: capBySlot.get(l.slotId) ?? null,
      activeCount: overlap.length,
      names: overlap.map((r) => r.name),
    };
  });
}

export async function buildOccupancySummary(
  db: Db,
  campaignId: string,
  windowStart: Date | null,
  windowEnd: Date | null
) {
  const occupancy = await fetchSlotOccupancy(db, campaignId, windowStart, windowEnd);
  return slotConflictSummary(occupancy);
}

/**
 * PRÉ-CHECK READ-ONLY (motivo concreto de bloqueio — usado na revisão,
 * no GET /revisao e na pré-validação do lote). O applyAgendaAction
 * revalida tudo dentro da transação (autoridade final).
 */
export async function checkAgendaAction(
  db: Db,
  input: {
    campaignId: string;
    action: AgendaAction;
    displayStartsAt?: Date | null;
    displayEndsAt?: Date | null;
    scopeHash?: string | null;
    now?: Date;
  }
): Promise<AgendaActionResult> {
  const now = input.now ?? new Date();
  const campaign = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, input.campaignId),
  });
  if (!campaign) return { ok: false, reason: "campanha_nao_encontrada" };

  const windowEnd =
    campaign.displayStartsAt != null ? campaign.displayEndsAt : campaign.endsAt;
  const allowed = actionAllowed(campaign.status, input.action, { windowEnd, now });
  if (!allowed.ok) return { ok: false, reason: allowed.reason };

  if (input.action === "agendar" || input.action === "publicar_agora") {
    const displayStartsAt =
      input.action === "publicar_agora" ? now : (input.displayStartsAt ?? null);
    const displayEndsAt = input.displayEndsAt ?? null;
    if (input.action === "agendar") {
      if (!displayStartsAt) return { ok: false, reason: "inicio_obrigatorio" };
      const win = validateScheduleWindow(displayStartsAt, displayEndsAt, now);
      if (!win.ok) return { ok: false, reason: win.reason };
    } else if (displayEndsAt && displayEndsAt.getTime() <= now.getTime()) {
      return { ok: false, reason: "fim_no_passado" };
    }

    const scope = await buildCurrentScope(db, input.campaignId);
    if (!scope) return { ok: false, reason: "escopo_indisponivel" };
    if (scope.snapshot.creatives.length === 0) {
      return { ok: false, reason: "sem_criativo_para_veicular" };
    }
    if (input.scopeHash && input.scopeHash !== scope.hash) {
      return { ok: false, reason: "escopo_alterado_desde_revisao" };
    }
    const occupancy = await fetchSlotOccupancy(db, input.campaignId, displayStartsAt, displayEndsAt);
    const summary = slotConflictSummary(occupancy);
    if (!summary.ok) {
      const conflito = summary.items.find((i) => i.state === "conflito");
      return { ok: false, reason: `conflito_capacidade:${conflito?.slotNumber ?? "?"}` };
    }
    return {
      ok: true,
      reason: "pronto_para_aplicar",
      phase: computeCampaignPhase({
        now,
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        displayStartsAt,
      }),
    };
  }

  return { ok: true, reason: "pronto_para_aplicar" };
}

/**
 * AÇÃO TRANSACIONAL — serializada por campanha (advisory xact lock),
 * com revalidação de snapshot e aprovação vinculada. Nada aqui é
 * autônomo: o operador autenticado é o ator de cada linha da trilha.
 */
export async function applyAgendaAction(
  input: AgendaActionInput
): Promise<AgendaActionResult> {
  const db = getDb();
  if (!db) return { ok: false, reason: "banco_indisponivel" };
  const now = input.now ?? new Date();
  const environment = input.environment ?? process.env.AD_ENVIRONMENT ?? "dev";

  return db.transaction(async (tx) => {
    // Serialização por campanha — decisões concorrentes entram em fila.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.campaignId}))`);

    const campaign = await tx.query.adCampaigns.findFirst({
      where: eq(adCampaigns.id, input.campaignId),
    });
    if (!campaign) return { ok: false, reason: "campanha_nao_encontrada" };

    const windowEnd =
      campaign.displayStartsAt != null ? campaign.displayEndsAt : campaign.endsAt;
    const allowed = actionAllowed(campaign.status, input.action, { windowEnd, now });
    if (!allowed.ok) return { ok: false, reason: allowed.reason };

    const trail = async (extra: {
      action: string;
      snapshot?: CampaignScopeSnapshot | null;
      hash?: string | null;
      scheduledFor?: Date | null;
      approvalId?: string | null;
      executedAt?: Date | null;
      revokedAt?: Date | null;
      revokedBy?: string | null;
      reason?: string | null;
    }) => {
      const [row] = await tx
        .insert(adScheduleTrail)
        .values({
          campaignId: input.campaignId,
          action: extra.action,
          actorUserId: input.actor.userId,
          actorRole: input.actor.role,
          scopeSnapshot: extra.snapshot ?? null,
          scopeHash: extra.hash ?? null,
          scheduledFor: extra.scheduledFor ?? null,
          approvalId: extra.approvalId ?? null,
          executedAt: extra.executedAt ?? null,
          revokedAt: extra.revokedAt ?? null,
          revokedBy: extra.revokedBy ?? null,
          reason: extra.reason ?? null,
        })
        .returning({ id: adScheduleTrail.id });
      return row?.id ?? null;
    };

    const revokePendingSchedule = async () => {
      if (!campaign.scheduleJobId) return;
      await tx
        .update(adJobs)
        .set({ status: "CANCELADA", updatedAt: now })
        .where(and(eq(adJobs.id, campaign.scheduleJobId), eq(adJobs.status, "APROVADA")));
      await tx
        .update(adOperationApprovals)
        .set({ status: "REVOGADA", revokedAt: now, updatedAt: now })
        .where(
          and(
            eq(adOperationApprovals.jobId, campaign.scheduleJobId),
            eq(adOperationApprovals.status, "APROVADA")
          )
        );
    };

    /* ------------------------- AGENDAR ------------------------- */
    if (input.action === "agendar" || input.action === "publicar_agora") {
      const displayStartsAt =
        input.action === "publicar_agora" ? now : (input.displayStartsAt ?? null);
      const displayEndsAt = input.displayEndsAt ?? null;

      if (input.action === "agendar") {
        if (!displayStartsAt) return { ok: false, reason: "inicio_obrigatorio" };
        const win = validateScheduleWindow(displayStartsAt, displayEndsAt, now);
        if (!win.ok) return { ok: false, reason: win.reason };
      } else if (displayEndsAt && displayEndsAt.getTime() <= now.getTime()) {
        return { ok: false, reason: "fim_no_passado" };
      }

      const scope = await buildCurrentScope(tx as unknown as Db, input.campaignId);
      if (!scope) return { ok: false, reason: "escopo_indisponivel" };
      if (scope.snapshot.creatives.length === 0) {
        return { ok: false, reason: "sem_criativo_para_veicular" };
      }
      // Revalidação do snapshot exibido na revisão (A12-T09).
      if (input.scopeHash && input.scopeHash !== scope.hash) {
        return { ok: false, reason: "escopo_alterado_desde_revisao" };
      }

      const occupancy = await fetchSlotOccupancy(tx as unknown as Db, input.campaignId, displayStartsAt, displayEndsAt);
      const summary = slotConflictSummary(occupancy);
      if (!summary.ok) {
        return { ok: false, reason: `conflito_capacidade:${summary.items.find((i) => i.state === "conflito")?.slotNumber ?? "?"}` };
      }

      const validUntil = displayEndsAt ?? null;
      const operation = `${input.action}_campanha`;
      const [approval] = await tx
        .insert(adOperationApprovals)
        .values({
          operation,
          status: "APROVADA",
          artifactHash: scope.hash,
          scope: scope.snapshot as unknown as Record<string, unknown>,
          environment,
          approvedBy: input.actor.userId || null,
          approvedAt: now,
          validUntil,
          createdBy: input.actor.userId || null,
        })
        .returning({ id: adOperationApprovals.id });

      let jobId: string | null = null;
      const effDisplayStart: Date = displayStartsAt ?? now;
      if (input.action === "agendar") {
        const [job] = await tx
          .insert(adJobs)
          .values({
            kind: "aplicar_agendamento",
            status: "APROVADA",
            payload: {
              campaignId: input.campaignId,
              artifactHash: scope.hash,
              scopeHash: scope.hash,
              scheduledFor: effDisplayStart.toISOString(),
              action: "ativar",
              displayStartsAt: effDisplayStart.toISOString(),
              displayEndsAt: displayEndsAt ? displayEndsAt.toISOString() : null,
            },
          })
          .returning({ id: adJobs.id });
        jobId = job?.id ?? null;
        if (jobId) {
          await tx
            .update(adOperationApprovals)
            .set({ jobId })
            .where(eq(adOperationApprovals.id, approval.id));
        }
      }

      await tx
        .update(adCampaigns)
        .set({
          status: input.action === "agendar" ? "agendada" : "ativa",
          isActive: true,
          displayStartsAt,
          displayEndsAt,
          scheduleHash: scope.hash,
          scheduleJobId: jobId,
          pausedAt: null,
        })
        .where(eq(adCampaigns.id, input.campaignId));

      const trailId = await trail({
        action: input.action,
        snapshot: scope.snapshot,
        hash: scope.hash,
        scheduledFor: input.action === "agendar" ? displayStartsAt : null,
        approvalId: approval.id,
        executedAt: input.action === "publicar_agora" ? now : null,
        reason:
          occupancy.some((o) => o.capacity === null)
            ? "capacidade_nao_configurada_registrada_para_revisao"
            : null,
      });

      return {
        ok: true,
        reason: "aplicado",
        trailId: trailId ?? undefined,
        jobId: jobId ?? undefined,
        approvalId: approval.id,
        phase: computeCampaignPhase({
          now,
          startsAt: campaign.startsAt,
          endsAt: campaign.endsAt,
          displayStartsAt,
        }),
      };
    }

    /* ------------------------- PAUSAR ------------------------- */
    if (input.action === "pausar") {
      await revokePendingSchedule();
      await tx
        .update(adCampaigns)
        .set({ status: "pausada", isActive: false, pausedAt: now })
        .where(eq(adCampaigns.id, input.campaignId));
      const trailId = await trail({ action: "pausar", reason: input.reason ?? null });
      return { ok: true, reason: "aplicado", trailId: trailId ?? undefined };
    }

    /* ------------------------- RETOMAR ------------------------- */
    if (input.action === "retomar") {
      const displayFuture =
        campaign.displayStartsAt != null && campaign.displayStartsAt.getTime() > now.getTime();
      await tx
        .update(adCampaigns)
        .set({
          status: displayFuture ? "agendada" : "ativa",
          isActive: true,
          pausedAt: null,
        })
        .where(eq(adCampaigns.id, input.campaignId));
      const trailId = await trail({ action: "retomar", reason: input.reason ?? null });
      return { ok: true, reason: "aplicado", trailId: trailId ?? undefined };
    }

    /* --------------------- CANCELAR AGENDAMENTO --------------------- */
    if (input.action === "cancelar_agendamento") {
      await revokePendingSchedule();
      await tx
        .update(adCampaigns)
        .set({
          status: "rascunho",
          scheduleHash: null,
          scheduleJobId: null,
          pausedAt: null,
        })
        .where(eq(adCampaigns.id, input.campaignId));
      const trailId = await trail({
        action: "cancelar_agendamento",
        reason: input.reason ?? null,
        revokedAt: now,
        revokedBy: input.actor.userId,
      });
      return { ok: true, reason: "aplicado", trailId: trailId ?? undefined };
    }

    /* ------------------------- ENCERRAR ------------------------- */
    if (input.action === "encerrar") {
      await revokePendingSchedule();
      const scope = await buildCurrentScope(tx as unknown as Db, input.campaignId);
      await tx
        .update(adCampaigns)
        .set({
          status: "encerrada",
          isActive: false,
          closedAt: now,
          closedReason: input.reason ?? null,
          scheduleJobId: null,
        })
        .where(eq(adCampaigns.id, input.campaignId));
      const trailId = await trail({
        action: "encerrar",
        snapshot: scope?.snapshot ?? null,
        hash: scope?.hash ?? null,
        reason: input.reason ?? null,
        executedAt: now,
      });
      return { ok: true, reason: "aplicado", trailId: trailId ?? undefined };
    }

    return { ok: false, reason: "acao_desconhecida" };
  });
}
export async function listDueScheduleJobs(db: Db, now: Date = new Date()) {
  const jobs = await db.query.adJobs.findMany({
    where: and(
      inArray(adJobs.kind, ["aplicar_agendamento", "encerrar_campanha"]),
      eq(adJobs.status, "APROVADA"),
      eq(adJobs.deadLetter, false),
      or(isNull(adJobs.leaseUntil), lte(adJobs.leaseUntil, now))
    ),
    limit: 50,
  });
  return jobs.filter((j) => {
    const scheduledFor = (j.payload as { scheduledFor?: string } | null)?.scheduledFor;
    if (!scheduledFor) return false;
    return new Date(scheduledFor).getTime() <= now.getTime();
  });
}

/** Agenda em janela [de, ate] com fases e vínculos (para calendário/CSV). */
export async function listAgendaWindow(db: Db, de: Date, ate: Date) {
  const rows = await db
    .select({
      id: adCampaigns.id,
      name: adCampaigns.name,
      status: adCampaigns.status,
      startsAt: adCampaigns.startsAt,
      endsAt: adCampaigns.endsAt,
      displayStartsAt: adCampaigns.displayStartsAt,
      displayEndsAt: adCampaigns.displayEndsAt,
      pausedAt: adCampaigns.pausedAt,
      closedAt: adCampaigns.closedAt,
      scheduleJobId: adCampaigns.scheduleJobId,
    })
    .from(adCampaigns)
    .where(
      and(
        inArray(adCampaigns.status, ["rascunho", "agendada", "ativa", "pausada", "encerrada", "cancelada", "restaurada"]),
        or(
          sql`(${adCampaigns.displayStartsAt} IS NOT NULL AND ${adCampaigns.displayStartsAt} < ${ate.toISOString()} AND (${adCampaigns.displayEndsAt} IS NULL OR ${adCampaigns.displayEndsAt} > ${de.toISOString()}))`,
          and(
            sql`${adCampaigns.displayStartsAt} IS NULL`,
            or(
              sql`(${adCampaigns.endsAt} IS NULL AND ${adCampaigns.startsAt} IS NOT NULL)`,
              sql`(${adCampaigns.startsAt} IS NOT NULL AND ${adCampaigns.startsAt} < ${ate.toISOString()} AND (${adCampaigns.endsAt} IS NULL OR ${adCampaigns.endsAt} > ${de.toISOString()}))`
            )
          )
        )
      )
    )
    .limit(300);

  const now = new Date();
  return rows.map((r) => ({
    ...r,
    phase: computeCampaignPhase({
      now,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      displayStartsAt: r.displayStartsAt,
    }),
  }));
}

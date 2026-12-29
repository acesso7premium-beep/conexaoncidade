import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { eq } from "drizzle-orm";
import { adCampaigns } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import {
  buildCurrentScope,
  checkAgendaAction,
  fetchSlotOccupancy,
} from "@/lib/comercial/janela2/agenda-routes";
import {
  computeCampaignPhase,
  slotConflictSummary,
} from "@/lib/comercial/janela2/agenda";

/**
 * PRT 020 ADENDO 012 — FASE A: REVISÃO ANTES DA CONFIRMAÇÃO.
 * GET /api/v1/admin/ads/campanhas/[id]/revisao — payload da revisão:
 * snapshot canônico + hash, peças/slots/links, fase atual, conflitos por
 * capacidade e motivo concreto de bloqueio para cada ação. A tela de
 * confirmação usa este hash; alteração posterior invalida (A12-T09).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para revisar campanhas.", 403);
  }
  const { id } = await params;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const campaign = await db.query.adCampaigns.findFirst({
    where: eq(adCampaigns.id, id),
  });
  if (!campaign) return apiError("not_found", "Campanha não encontrada.", 404);

  const now = new Date();
  const scope = await buildCurrentScope(db, id);
  const occupancy = await fetchSlotOccupancy(
    db,
    id,
    campaign.displayStartsAt,
    campaign.displayStartsAt != null ? campaign.displayEndsAt : campaign.endsAt
  );
  const conflicts = slotConflictSummary(occupancy);

  const checks = await Promise.all(
    (
      ["publicar_agora", "agendar", "pausar", "retomar", "cancelar_agendamento", "encerrar"] as const
    ).map(async (action) => {
      const check = await checkAgendaAction(db, { campaignId: id, action });
      return { action, check };
    })
  );

  return NextResponse.json({
    geradoEm: now.toISOString(),
    fusoArmazenamento: "UTC",
    campanha: {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      fase: computeCampaignPhase({
        now,
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        displayStartsAt: campaign.displayStartsAt,
      }),
      vigenciaContratual: {
        startsAt: campaign.startsAt?.toISOString() ?? null,
        endsAt: campaign.endsAt?.toISOString() ?? null,
      },
      janelaExibicao: {
        displayStartsAt: campaign.displayStartsAt?.toISOString() ?? null,
        displayEndsAt: campaign.displayEndsAt?.toISOString() ?? null,
      },
    },
    escopo: scope?.snapshot ?? null,
    escopoHash: scope?.hash ?? null,
    conflitos: conflicts.items,
    acoes: checks.map(({ action, check }) => ({ action, ...check })),
  });
}

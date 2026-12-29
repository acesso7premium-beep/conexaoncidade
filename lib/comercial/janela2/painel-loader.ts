/**
 * PRT 020 ADENDO 012 — FASE D: LOADER compartilhado do painel do
 * anunciante (API /me e página /conta/anunciante usam a MESMA lógica —
 * nenhuma divergência de autorização possível entre rotas).
 */

import type { Db } from "@/lib/db";
import {
  advertiserMemberships,
  adMetricEvents,
  adRenewalRequests,
  redirectEvents,
} from "@/lib/db/schema/comercial";
import { adCampaigns, advertisers } from "@/lib/db/schema/business";
import { PANEL_PERMISSIONS, type AdvertiserRole } from "@/lib/comercial/panel";
import {
  acoesPorPapel,
  buildPainelCampanhas,
  buildPainelMetricas,
  painelEstado,
  type PainelCampanhaWindow,
} from "@/lib/comercial/janela2/painel-anunciante";

export async function loadPainelAnunciante(db: Db, userId: string) {
  const memberships = await db.query.advertiserMemberships.findMany({
    where: (t, { eq }) => eq(t.userId, userId),
    limit: 20,
  });
  const estado = painelEstado(memberships);

  if (estado !== "ativo") {
    return {
      estado,
      vinculos: memberships.map((m) => ({
        anuncianteId: m.advertiserId,
        papel: m.role,
        status: m.status,
        conviteExpiracao: m.inviteExpiresAt,
      })),
      campanhas: [],
      metricas: null,
      renovacoes: [],
      acoes: [],
      aviso:
        estado === "sem_vinculo"
          ? "Nenhum vínculo com organização anunciante — solicite o convite ao administrador do veículo."
          : estado === "pendente"
            ? "Convite pendente de aprovação humana."
            : "Vínculo revogado — procure o administrador do veículo.",
    };
  }

  const active = memberships.filter((m) => m.status === "ativa");
  const advertiserIds = [...new Set(active.map((m) => m.advertiserId))];
  const [advertiserRows, campaigns] = await Promise.all([
    db.query.advertisers.findMany({
      where: (t, { inArray: ia }) => ia(t.id, advertiserIds),
      limit: 20,
      columns: { id: true, name: true, city: true },
    }),
    db.query.adCampaigns.findMany({
      where: (t, { inArray: ia }) => ia(t.advertiserId, advertiserIds),
      limit: 100,
      columns: {
        id: true,
        name: true,
        status: true,
        startsAt: true,
        endsAt: true,
        displayStartsAt: true,
        displayEndsAt: true,
      },
    }),
  ]);
  const nameById = new Map(advertiserRows.map((a) => [a.id, a.name]));
  const now = new Date();
  const campaignIds = campaigns.map((c) => c.id);
  const windowsById = new Map<string, PainelCampanhaWindow>(
    campaigns.map((c) => [
      c.id,
      { startsAt: c.startsAt, endsAt: c.endsAt, displayStartsAt: c.displayStartsAt },
    ])
  );
  const ownIds = new Set(campaignIds);

  const [metricRows, redirectRows, renewals] = await Promise.all([
    campaignIds.length
      ? db.query.adMetricEvents.findMany({
          where: (t, { inArray: ia }) => ia(t.campaignId, campaignIds),
          limit: 5000,
          columns: { campaignId: true, kind: true, occurredAt: true, excluded: true, exclusionReason: true },
        })
      : Promise.resolve([]),
    db.query.redirectEvents.findMany({ limit: 5000, columns: { id: true, peca: true, slot: true, class: true, occurredAt: true } }),
    campaignIds.length
      ? db.query.adRenewalRequests.findMany({
          where: (t, { inArray: ia }) => ia(t.campaignId, campaignIds),
          limit: 50,
        })
      : Promise.resolve([]),
  ]);

  const janCampaign = campaigns.find((c) => c.name.includes("INSTITUCIONAL DE JANEIRO"));
  const redirectEventsForSelf = janCampaign
    ? redirectRows.map((r) => ({
        campaignId: janCampaign.id,
        kind: "clique" as const,
        occurredAt: r.occurredAt,
        isTest: r.class === "teste",
        invalid: false,
      }))
    : [];

  const metricas = buildPainelMetricas(
    [
      ...metricRows.map((e) => ({
        campaignId: e.campaignId,
        kind: e.kind as "clique" | "render_servido" | "impressao_visivel",
        occurredAt: e.occurredAt,
        isTest: e.excluded && e.exclusionReason === "teste_preview",
        invalid: false,
      })),
      ...redirectEventsForSelf,
    ],
    windowsById,
    ownIds
  );

  const roles = [...new Set(active.map((m) => m.role))] as AdvertiserRole[];
  const acoes = [...new Set(roles.flatMap((r) => acoesPorPapel(r)))];

  return {
    estado,
    vinculos: active.map((m) => ({
      anuncianteId: m.advertiserId,
      anuncianteNome: nameById.get(m.advertiserId) ?? null,
      papel: m.role,
      permissoes: PANEL_PERMISSIONS[m.role as AdvertiserRole] ?? [],
    })),
    campanhas: buildPainelCampanhas(campaigns, now),
    metricas: {
      porFase: metricas.porFase,
      ctrContratual: metricas.ctrContratual,
      totalValidos: metricas.totalValidos,
      nota:
        "Render servido ≠ visibilidade; clique ≠ visita confirmada; cortesia e histórica NUNCA contam como entrega; CTR N/D sem denominador compatível.",
    },
    renovacoes: renewals.map((r) => ({
      campanhaId: r.campaignId,
      status: r.status,
      criadaEm: r.createdAt,
    })),
    acoes,
    aviso: null,
  };
}

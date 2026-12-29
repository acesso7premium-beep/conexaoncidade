/**
 * PRT 020 ADENDO 012 — FASE D (PAINEL REAL DO ANUNCIANTE): builder PURO.
 * Autorização NO SERVIDOR por vínculo Conexão ID (advertiser_memberships):
 * o anunciante NUNCA é escolhido pelo cliente. Estados explícitos
 * (sem_vinculo/pendente/revogada/ativo); cortesia CLARAMENTE separada
 * (nunca conta como entrega); métricas somente das PRÓPRIAS campanhas;
 * campos filtrados por papel (RBAC server-side — não apenas ocultar no
 * frontend). Nenhum placeholder conta como funcionalidade entregue.
 */

import { computeCampaignPhase } from "@/lib/comercial/janela2/agenda";
import { PANEL_PERMISSIONS, type AdvertiserRole } from "@/lib/comercial/panel";
import {
  classifyMetricEvent,
  computeCtr,
  type MetricKind,
  type MetricPhase,
} from "@/lib/comercial/janela2/metricas";

export type PainelEstado = "sem_vinculo" | "pendente" | "revogada" | "ativo";

export interface MembershipView {
  advertiserId: string;
  advertiserName: string;
  role: AdvertiserRole;
  status: string;
}

export interface CampaignView {
  id: string;
  nome: string;
  status: string;
  fase: string;
  /** true quando a exibição atual é CORTESIA (separada, sem cobrança). */
  cortesia: boolean;
  inicioContrato: Date | null;
  fimContrato: Date | null;
  exibicaoInicio: Date | null;
  exibicaoFim: Date | null;
}

export interface PainelMetricEvent {
  campaignId: string | null;
  kind: MetricKind;
  occurredAt: Date;
  isTest: boolean;
  invalid: boolean;
}

export interface PainelCampanhaWindow {
  startsAt: Date | null;
  endsAt: Date | null;
  displayStartsAt: Date | null;
}

/**
 * Estado do painel a partir dos vínculos reais: sem vínculo, pendente
 * (convite ainda não aprovado), revogada (existia e foi revogada) ou
 * ativo (pelo menos um vínculo ativo).
 */
export function painelEstado(
  memberships: Array<{ status: string }>
): PainelEstado {
  if (memberships.length === 0) return "sem_vinculo";
  if (memberships.some((m) => m.status === "ativa")) return "ativo";
  if (memberships.some((m) => m.status === "pendente")) return "pendente";
  return "revogada";
}

/** Campanhas próprias com fase e marca de cortesia (por timestamp real). */
export function buildPainelCampanhas(
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    startsAt: Date | null;
    endsAt: Date | null;
    displayStartsAt: Date | null;
    displayEndsAt: Date | null;
  }>,
  now: Date
): CampaignView[] {
  return campaigns.map((c) => {
    const fase = computeCampaignPhase({
      now,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      displayStartsAt: c.displayStartsAt,
    });
    return {
      id: c.id,
      nome: c.name,
      status: c.status,
      fase,
      cortesia: fase === "CORTESIA",
      inicioContrato: c.startsAt,
      fimContrato: c.endsAt,
      exibicaoInicio: c.displayStartsAt,
      exibicaoFim: c.displayEndsAt,
    };
  });
}

/**
 * Métricas SOMENTE das próprias campanhas: cada evento é classificado
 * por timestamp real contra a janela DA SUA campanha; eventos de outras
 * campanhas nunca entram. Cortesia/histórica nunca contam como entrega.
 */
export function buildPainelMetricas(
  events: PainelMetricEvent[],
  windowsById: Map<string, PainelCampanhaWindow>,
  ownCampaignIds: Set<string>
): {
  porFase: Record<MetricPhase, Record<MetricKind, number>>;
  ctrContratual: number | "N/D";
  totalValidos: number;
} {
  const porFase: Record<MetricPhase, Record<MetricKind, number>> = {
    CORTESIA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    CONTRATUAL: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    HISTORICA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    TESTE_PREVIEW: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    NAO_ATRIBUIDA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
  };
  let totalValidos = 0;
  for (const e of events) {
    if (!e.campaignId || !ownCampaignIds.has(e.campaignId)) continue;
    const window = windowsById.get(e.campaignId) ?? null;
    const c = classifyMetricEvent(
      {
        kind: e.kind,
        campaignId: e.campaignId,
        pieceRef: null,
        slotNumber: null,
        surface: null,
        device: null,
        citySlug: null,
        source: "portal",
        dedupKey: null,
        occurredAt: e.occurredAt,
        isTest: e.isTest,
        invalidInteraction: e.invalid,
      },
      window
    );
    if (c.excluded) continue;
    porFase[c.phase][e.kind] += 1;
    totalValidos += 1;
  }
  const ctrContratual = computeCtr(
    porFase.CONTRATUAL.clique,
    porFase.CONTRATUAL.impressao_visivel
  );
  return { porFase, ctrContratual, totalValidos };
}

/**
 * Filtro por papel (RBAC NO SERVIDOR): seções e campos são reduzidos
 * antes de qualquer serialização — não é apenas ocultar no frontend.
 */
export function filtrarPorPapel<T extends Record<string, unknown>>(
  role: AdvertiserRole,
  sections: Record<string, T>
): Record<string, T> {
  const permissions = new Set(PANEL_PERMISSIONS[role]);
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(sections)) {
    const action = `ver_${key}`;
    if (permissions.has(action as never)) out[key] = value;
  }
  // ver_dashboard/ver_campanhas sempre visíveis quando o vínculo é ativo.
  return out;
}

/** Ações permitidas por papel (para o frontend renderizar botões reais). */
export function acoesPorPapel(role: AdvertiserRole): string[] {
  return PANEL_PERMISSIONS[role];
}

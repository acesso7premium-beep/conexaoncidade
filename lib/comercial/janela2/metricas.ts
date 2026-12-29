/**
 * PRT 020 ADENDO 012 — FASE C (MÉTRICAS VERIFICÁVEIS): regras PURAS.
 * Definições honestas: render_servido ≠ visibilidade; impressão visível
 * só quando instrumentada (regra documentada); clique ≠ visita ao
 * destino; CTR com denominador compatível ou N/D; períodos sem
 * instrumentação são LACUNAS (nunca zero). Fase (cortesia/contratual/
 * histórica) SEMPRE calculada no servidor por timestamp real contra a
 * janela aprovada imutável — nunca por parâmetro do cliente. Dedup por
 * chave opaca; bots/prefetch/HEAD/testes excluídos com motivo.
 */

import { computeCampaignPhase, type CampaignPhase } from "@/lib/comercial/janela2/agenda";

export type MetricKind = "render_servido" | "impressao_visivel" | "clique";

export type MetricPhase = Extract<CampaignPhase, "CORTESIA" | "CONTRATUAL" | "HISTORICA"> | "TESTE_PREVIEW" | "NAO_ATRIBUIDA";

export const METRIC_PHASES: MetricPhase[] = [
  "CORTESIA",
  "CONTRATUAL",
  "HISTORICA",
  "TESTE_PREVIEW",
  "NAO_ATRIBUIDA",
];

export interface EventInput {
  kind: MetricKind;
  campaignId: string | null;
  pieceRef: string | null;
  slotNumber: number | null;
  surface: string | null;
  device: string | null;
  citySlug: string | null;
  source: string;
  dedupKey: string | null;
  /** Sempre o timestamp do SERVIDOR (cliente nunca manda). */
  occurredAt: Date;
  isTest: boolean;
  /** true quando a interação foi rejeitada por bot/prefetch/HEAD. */
  invalidInteraction: boolean;
}

export interface ClassifiedEvent {
  kind: MetricKind;
  phase: MetricPhase;
  excluded: boolean;
  exclusionReason: string | null;
  dedupKey: string | null;
}

export interface CampaignWindow {
  startsAt: Date | null;
  endsAt: Date | null;
  displayStartsAt: Date | null;
}

/**
 * Classifica fase e exclusão (A12-T20/T21): fase por timestamp real;
 * teste/preview/bot/prefetch/HEAD → TESTE_PREVIEW/excluído com motivo;
 * campanha sem janela → NAO_ATRIBUIDA. Nunca confiar em fase do cliente.
 */
export function classifyMetricEvent(
  input: EventInput,
  window: CampaignWindow | null
): ClassifiedEvent {
  if (input.isTest) {
    return {
      kind: input.kind,
      phase: "TESTE_PREVIEW",
      excluded: true,
      exclusionReason: "teste_preview",
      dedupKey: input.dedupKey,
    };
  }
  if (input.invalidInteraction) {
    return {
      kind: input.kind,
      phase: "NAO_ATRIBUIDA",
      excluded: true,
      exclusionReason: "interacao_invalida_bot_prefetch_head",
      dedupKey: input.dedupKey,
    };
  }
  if (!input.campaignId || !window) {
    return {
      kind: input.kind,
      phase: "NAO_ATRIBUIDA",
      excluded: true,
      exclusionReason: "campanha_ou_janela_indisponivel",
      dedupKey: input.dedupKey,
    };
  }
  const phase = computeCampaignPhase({
    now: input.occurredAt,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    displayStartsAt: window.displayStartsAt,
  });
  if (phase === "FORA_DE_JANELA" || phase === "SEM_VIGENCIA") {
    return {
      kind: input.kind,
      phase: "NAO_ATRIBUIDA",
      excluded: true,
      exclusionReason: `fora_da_janela:${phase.toLowerCase()}`,
      dedupKey: input.dedupKey,
    };
  }
  return { kind: input.kind, phase, excluded: false, exclusionReason: null, dedupKey: input.dedupKey };
}

/**
 * Valida a chave de dedup do cliente: opaca, tamanho limitado, sem PII
 * óbvia (proibido e-mail/telefone/CPF). UUIDs/hex/base64url ok.
 */
export function validDedupKey(key: string | null): key is string {
  if (key === null || key.length === 0) return false;
  if (key.length > 96) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return false;
  // Padrões óbvios de PII recusados (nunca coletar PII desnecessária).
  if (/@/.test(key)) return false;
  if (/^\d{11}$/.test(key)) return false; // CPF-like
  if (/^\d{10,13}$/.test(key)) return false; // telefone-like
  return true;
}

/** CTR = 100 × cliques válidos / impressões válidas do MESMO escopo;
 *  denominador zero/ausente → N/D (nunca número fabricado). */
export function computeCtr(clicks: number, impressions: number | null | undefined): number | "N/D" {
  if (impressions === null || impressions === undefined || impressions <= 0) return "N/D";
  return Math.round((100 * clicks * 100) / impressions) / 100;
}

export interface DailyAggregate {
  day: string; // YYYY-MM-DD (UTC)
  phase: MetricPhase;
  kind: MetricKind;
  count: number;
}

/** Agregação diária de eventos VÁLIDOS (excluídos nunca somam). */
export function aggregateDaily(
  events: Array<{ occurredAt: Date; kind: MetricKind; phase: MetricPhase; excluded: boolean }>
): DailyAggregate[] {
  const map = new Map<string, DailyAggregate>();
  for (const e of events) {
    if (e.excluded) continue;
    const day = e.occurredAt.toISOString().slice(0, 10);
    const key = `${day}|${e.phase}|${e.kind}`;
    const cur = map.get(key);
    if (cur) cur.count += 1;
    else map.set(key, { day, phase: e.phase, kind: e.kind, count: 1 });
  }
  return [...map.values()].sort((a, b) => (a.day + a.phase + a.kind).localeCompare(b.day + b.phase + b.kind));
}

export interface QualityReport {
  totalRecebidos: number;
  validos: number;
  excluidos: number;
  porMotivo: Record<string, number>;
  /** Lacunas de instrumentação: dias sem NENHUM evento (não é zero!). */
  lacunasDias: string[];
  semInstrumentacao: boolean;
}

/**
 * Relatório de qualidade: excluídos por motivo e LACUNAS de dias sem
 * eventos no intervalo (período sem instrumentação ≠ zero).
 */
export function qualityReport(
  events: Array<{ occurredAt: Date; excluded: boolean; exclusionReason: string | null }>,
  de: Date,
  ate: Date
): QualityReport {
  const porMotivo: Record<string, number> = {};
  let excluidos = 0;
  let validos = 0;
  const diasComEventos = new Set<string>();
  for (const e of events) {
    if (e.excluded) {
      excluidos += 1;
      const motivo = e.exclusionReason ?? "nao_informado";
      porMotivo[motivo] = (porMotivo[motivo] ?? 0) + 1;
    } else {
      validos += 1;
    }
    diasComEventos.add(e.occurredAt.toISOString().slice(0, 10));
  }
  const lacunasDias: string[] = [];
  const start = new Date(Date.UTC(de.getUTCFullYear(), de.getUTCMonth(), de.getUTCDate()));
  const end = new Date(Date.UTC(ate.getUTCFullYear(), ate.getUTCMonth(), ate.getUTCDate()));
  for (let t = start.getTime(); t <= end.getTime(); t += 24 * 60 * 60 * 1000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (!diasComEventos.has(day)) lacunasDias.push(day);
  }
  return {
    totalRecebidos: validos + excluidos,
    validos,
    excluidos,
    porMotivo,
    lacunasDias,
    semInstrumentacao: validos + excluidos === 0,
  };
}

/** Heurística de bot DOCUMENTADA (nunca fingerprinting nem IP persistente). */
const BOT_UA_FRAGMENTS = [
  "bot", "crawl", "spider", "slurp", "preview", "headless",
  "chrome-lighthouse", "pingdom", "uptime", "monitor",
] as const;

/** Interação inválida: método não-POST, HEAD, ou UA de bot conhecido. */
export function invalidInteraction(method: string, userAgent: string | null): boolean {
  if (method === "HEAD") return true;
  if (method !== "POST" && method !== "GET") return true;
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return true; // sem UA = provável bot (documentado)
  return BOT_UA_FRAGMENTS.some((f) => ua.includes(f));
}

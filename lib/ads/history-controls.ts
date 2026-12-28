/**
 * PRT 020 ADENDO 001 — CENTRAL DE CONTROLE E MEMÓRIA PUBLICITÁRIA.
 * Funções puras de decisão de exibição:
 *  - controles por escopo com precedência (mais específico vence global),
 *    com publicidade COMERCIAL e HISTÓRICA independentes;
 *  - janela de agendamento (validFrom/validTo) respeitada;
 *  - modos de campanha histórica (original|atual|nenhuma) com preferência
 *    pelo ORIGINAL do período;
 *  - preservação da Anistia (campanhas restauradas seguem exibíveis
 *    independentemente da vigência original, respeitando seus controles);
 *  - visualizações históricas separadas das impressões comerciais.
 * Ausência de controle = comportamento atual preservado (nenhum desligado
 * por padrão).
 */

export type DisplayScope =
  | "global"
  | "pagina"
  | "campanha"
  | "espaco"
  | "dispositivo"
  | "municipio"
  | "miniportal";

export type DisplayKind = "comercial" | "historico";

export interface DisplayControlRow {
  scope: DisplayScope;
  targetKey: string;
  kind: DisplayKind;
  enabled: boolean;
  validFrom: Date | null;
  validTo: Date | null;
}

export interface DisplayContext {
  page: string;
  campaignId: string;
  slotNumber: number;
  device: "desktop" | "tablet" | "mobile";
  municipalitySlug: string;
  miniportalSlug: string | null;
}

const SCOPE_PRECEDENCE: DisplayScope[] = [
  "espaco",
  "campanha",
  "pagina",
  "municipio",
  "miniportal",
  "dispositivo",
  "global",
];

function controlActive(c: DisplayControlRow, now: Date): boolean {
  if (c.validFrom && c.validFrom.getTime() > now.getTime()) return false;
  if (c.validTo && c.validTo.getTime() <= now.getTime()) return false;
  return true;
}

/**
 * Decide se a peça pode ser exibida: primeiro controle explícito
 * (mais específico) vence; se nenhum controle existe, exibe (default).
 */
export function resolveDisplayDecision(
  controls: DisplayControlRow[],
  kind: DisplayKind,
  context: DisplayContext,
  now: Date
): { display: boolean; matched: DisplayControlRow | null } {
  const kindControls = controls.filter((c) => c.kind === kind && controlActive(c, now));
  const targetByScope: Record<DisplayScope, string> = {
    espaco: String(context.slotNumber),
    campanha: context.campaignId,
    pagina: context.page,
    municipio: context.municipalitySlug,
    miniportal: context.miniportalSlug ?? "",
    dispositivo: context.device,
    global: "",
  };
  for (const scope of SCOPE_PRECEDENCE) {
    const hit = kindControls.find(
      (c) => c.scope === scope && c.targetKey === targetByScope[scope]
    );
    if (hit) return { display: hit.enabled, matched: hit };
  }
  return { display: true, matched: null };
}

export type HistoryMode = "original" | "atual" | "nenhuma";

export interface HistoryModeRow {
  campaignId: string;
  mode: string;
}

/** Modo da campanha histórica — preferencial ORIGINAL do período. */
export function resolveHistoryMode(
  modes: HistoryModeRow[],
  campaignId: string
): HistoryMode {
  const row = modes.find((m) => m.campaignId === campaignId);
  const mode = row?.mode ?? "original";
  return mode === "atual" || mode === "nenhuma" ? mode : "original";
}

export interface HistoryCampaignRow {
  id: string;
  status: string;
  startsAt: Date | null;
  endsAt: Date | null;
  /** Anistia: restauradas/restaurada-histórica permanecem exibíveis. */
  restoredStatuses?: string[];
}

/**
 * Elegibilidade de uma campanha para o acervo histórico de um período:
 * ativa no período OU restaurada pela Anistia (independentemente da
 * vigência comercial original — regra do adendo).
 */
export function campaignVisibleInPeriod(
  campaign: HistoryCampaignRow,
  year: number,
  month: number,
  restoredStatuses: string[] = ["restaurada", "restaurada_historica", "restaurada-histórica"]
): boolean {
  if (restoredStatuses.includes(campaign.status)) return true;
  if (!campaign.startsAt || !campaign.endsAt) return false;
  const periodStart = new Date(Date.UTC(year, month - 1, 1));
  const periodEnd = new Date(Date.UTC(year, month, 1));
  return campaign.startsAt.getTime() < periodEnd.getTime() && campaign.endsAt.getTime() > periodStart.getTime();
}

export interface HistoryViewRow {
  id: string;
  campaignId: string | null;
  slotNumber: number | null;
  month: number;
  year: number;
  dedupKey: string | null;
}

/** Conta visualizações históricas (agregado por campanha/espaço/período). */
export function countHistoryViews(
  rows: HistoryViewRow[],
  filter: { campaignId?: string; slotNumber?: number; year?: number; month?: number }
): number {
  return rows.filter((r) => {
    if (filter.campaignId !== undefined && r.campaignId !== filter.campaignId) return false;
    if (filter.slotNumber !== undefined && r.slotNumber !== filter.slotNumber) return false;
    if (filter.year !== undefined && r.year !== filter.year) return false;
    if (filter.month !== undefined && r.month !== filter.month) return false;
    return true;
  }).length;
}

/** Chave de dedup (visitante/janela) — nunca contém PII. */
export function historyViewDedupKey(
  campaignId: string,
  slotNumber: number,
  year: number,
  month: number,
  anonVisitor: string,
  windowDay: string
): string {
  return `hv:${campaignId}:${slotNumber}:${year}-${month}:${anonVisitor}:${windowDay}`;
}

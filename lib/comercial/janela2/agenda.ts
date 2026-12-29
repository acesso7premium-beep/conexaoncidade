/**
 * PRT 020 ADENDO 012 — FASE A (PUBLICAÇÃO E AGENDAMENTO).
 * Camada de regras PURA (sem banco): fases cortesia/contratual/histórica,
 * snapshot imutável do escopo aprovado (hash SHA-256), validação de janela
 * (UTC no armazenamento; America/Sao_Paulo na interface), máquina de
 * estados das ações e resumo de conflitos por capacidade.
 *
 * Política humana: NADA aqui autoriza veiculação — apenas valida o que um
 * operador autenticado confirma. Aprovação de arte ≠ veiculação; agendamento
 * autorizado = autorização do snapshot (hashes/período/posições/destino).
 */

import { createHash } from "node:crypto";

/* ------------------------------------------------------------------ */
/* FASES (dimensão separada do status — nunca misturar com estado)    */
/* ------------------------------------------------------------------ */

export type CampaignPhase =
  | "CORTESIA"
  | "CONTRATUAL"
  | "HISTORICA"
  | "FORA_DE_JANELA"
  | "SEM_VIGENCIA";

export interface PhaseInput {
  now: Date;
  /** Vigência CONTRATUAL (original). */
  startsAt: Date | null;
  endsAt: Date | null;
  /** Janela de EXIBIÇÃO (PRT 007) — cortesia usa display antes do contrato. */
  displayStartsAt: Date | null;
}

/**
 * Classificação de fase por TIMESTAMP REAL contra a janela aprovada
 * imutável (A12-11): cortesia = exibição antes do início contratual;
 * contratual = [startsAt, endsAt) exclusivo no fim; histórica = após o
 * fim; FORA_DE_JANELA = antes do início da exibição (agendado futuro).
 * Nunca confiar em parâmetro de fase enviado pelo cliente.
 */
export function computeCampaignPhase(input: PhaseInput): CampaignPhase {
  const { now, startsAt, endsAt, displayStartsAt } = input;
  const t = now.getTime();
  if (displayStartsAt && displayStartsAt.getTime() > t) return "FORA_DE_JANELA";
  if (startsAt && startsAt.getTime() > t) {
    // Futuro contratual: CORTESIA somente se a exibição JÁ começou
    // (display anterior ao contrato); sem janela de exibição iniciada,
    // a campanha ainda não veicula → FORA_DE_JANELA.
    return displayStartsAt ? "CORTESIA" : "FORA_DE_JANELA";
  }
  if (startsAt && t >= startsAt.getTime() && endsAt && t < endsAt.getTime()) {
    return "CONTRATUAL";
  }
  if (endsAt && t >= endsAt.getTime()) return "HISTORICA";
  return "SEM_VIGENCIA";
}

/* ------------------------------------------------------------------ */
/* SNAPSHOT IMUTÁVEL DO ESCOPO (hash de versão/peças/posições/destino) */
/* ------------------------------------------------------------------ */

export interface SnapshotCreative {
  creativeId: string;
  name: string;
  type: string;
  viewport: string;
  width: number | null;
  height: number | null;
  fileUrl: string | null;
  active: boolean;
}

export interface SnapshotSlot {
  slotId: string;
  number: number | null;
  code: string;
}

export interface CampaignScopeSnapshot {
  v: 1;
  campaignId: string;
  period: {
    startsAt: string | null;
    endsAt: string | null;
    displayStartsAt: string | null;
    displayEndsAt: string | null;
  };
  slots: SnapshotSlot[];
  creatives: SnapshotCreative[];
  link: { urlTarget: string | null; whatsapp: string | null; utm: string | null };
}

export interface SnapshotParts {
  campaignId: string;
  period: CampaignScopeSnapshot["period"];
  slots: SnapshotSlot[];
  creatives: SnapshotCreative[];
  link: CampaignScopeSnapshot["link"];
}

/**
 * Snapshot canônico: ordenação determinística (slots por número/código,
 * criativos por id) — a ordem de entrada NUNCA altera o hash.
 */
export function canonicalScopeSnapshot(parts: SnapshotParts): CampaignScopeSnapshot {
  const byNumber = (a: SnapshotSlot, b: SnapshotSlot) =>
    (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER) ||
    a.code.localeCompare(b.code);
  const byId = (a: SnapshotCreative, b: SnapshotCreative) => a.creativeId.localeCompare(b.creativeId);
  return {
    v: 1,
    campaignId: parts.campaignId,
    period: { ...parts.period },
    slots: [...parts.slots].sort(byNumber),
    creatives: [...parts.creatives].sort(byId),
    link: { ...parts.link },
  };
}

/** JSON estável (ordem manual de chaves) → SHA-256 hex (64 chars). */
export function scopeSnapshotHash(snapshot: CampaignScopeSnapshot): string {
  const period = snapshot.period;
  const stable = [
    snapshot.v,
    snapshot.campaignId,
    period.startsAt ?? "null",
    period.endsAt ?? "null",
    period.displayStartsAt ?? "null",
    period.displayEndsAt ?? "null",
    snapshot.slots
      .map((s) => `${s.slotId}|${s.number ?? ""}|${s.code}`)
      .join(";"),
    snapshot.creatives
      .map(
        (c) =>
          `${c.creativeId}|${c.name}|${c.type}|${c.viewport}|${c.width ?? ""}|${c.height ?? ""}|${c.fileUrl ?? ""}|${c.active ? 1 : 0}`
      )
      .join(";"),
    snapshot.link.urlTarget ?? "null",
    snapshot.link.whatsapp ?? "null",
    snapshot.link.utm ?? "null",
  ].join("\u0000");
  return createHash("sha256").update(stable, "utf8").digest("hex");
}

/** Comparação canônica (A12-T09): qualquer alteração de peça/slot/link
 *  ou período invalida a autorização do escopo. */
export function snapshotMatches(a: CampaignScopeSnapshot, b: CampaignScopeSnapshot): boolean {
  return scopeSnapshotHash(a) === scopeSnapshotHash(b);
}

/* ------------------------------------------------------------------ */
/* DATAS (UTC no armazenamento; America/Sao_Paulo na interface)       */
/* ------------------------------------------------------------------ */

const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Aceita SOMENTE ISO 8601 com offset explícito (Z ou ±HH:MM) — string
 * "naive" (sem fuso) é REJEITADA (impossível converter sem ambiguidade).
 */
export function parseScheduledIso(value: string): Date | null {
  const v = value.trim();
  if (!ISO_WITH_OFFSET.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Converte "YYYY-MM-DDTHH:mm" digitado na interface (America/Sao_Paulo)
 * para Date UTC com offset FIXO -03:00. SP não tem horário de verão desde
 * 2019 (decreto federal) — documentado; se a regra mudar, revisar aqui.
 */
export function brtNaiveToUtc(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi) + 3 * 60 * 60 * 1000;
  const date = new Date(asUtc);
  // Consistência em BRT (UTC-3): 2026-02-30 → normalização → divergência.
  const brt = new Date(asUtc - 3 * 60 * 60 * 1000);
  if (
    brt.getUTCFullYear() !== y ||
    brt.getUTCMonth() !== mo - 1 ||
    brt.getUTCDate() !== d ||
    brt.getUTCHours() !== h ||
    brt.getUTCMinutes() !== mi
  ) {
    return null;
  }
  return date;
}

export interface WindowValidation {
  ok: boolean;
  reason: string;
}

/**
 * Janela de agendamento: início EXCLUSIVO no futuro (sem retrodatação —
 * atraso é lacuna documentada, nunca reposta), fim > início e fim no
 * futuro quando informado. Fim no passado = bloqueio.
 */
export function validateScheduleWindow(
  start: Date,
  end: Date | null,
  now: Date
): WindowValidation {
  if (end && start.getTime() >= end.getTime()) {
    return { ok: false, reason: "inicio_deve_ser_anterior_ao_fim" };
  }
  if (start.getTime() <= now.getTime()) {
    return { ok: false, reason: "agendamento_nao_retroage" };
  }
  if (end && end.getTime() <= now.getTime()) {
    return { ok: false, reason: "fim_no_passado" };
  }
  return { ok: true, reason: "valida" };
}

/* ------------------------------------------------------------------ */
/* MÁQUINA DE ESTADOS DAS AÇÕES (mapeada ao status real do schema)     */
/* ------------------------------------------------------------------ */

export type AgendaAction =
  | "publicar_agora"
  | "agendar"
  | "pausar"
  | "retomar"
  | "cancelar_agendamento"
  | "encerrar";

export interface ActionCheck {
  ok: boolean;
  reason: string;
}

/**
 * Transições legais por status real (rascunho/aguardando/agendada/ativa/
 * pausada/encerrada/cancelada/arquivada/restaurada/…). Retomada exige
 * janela restante compatível (A12: sem reposição de atraso).
 */
export function actionAllowed(
  status: string,
  action: AgendaAction,
  opts: { windowEnd: Date | null; now: Date }
): ActionCheck {
  switch (action) {
    case "publicar_agora":
      if (status === "ativa" || status === "restaurada") {
        return { ok: false, reason: "ja_esta_veiculando" };
      }
      if (status === "encerrada" || status === "cancelada" || status === "arquivada") {
        return { ok: false, reason: `status_${status}_nao_publicavel` };
      }
      return { ok: true, reason: "permitido" };

    case "agendar":
      if (status === "ativa" || status === "restaurada") {
        return { ok: false, reason: "ativa_nao_reagendada_sem_pausa" };
      }
      if (status === "encerrada" || status === "cancelada" || status === "arquivada") {
        return { ok: false, reason: `status_${status}_nao_agendavel` };
      }
      if (status === "agendada") {
        return { ok: false, reason: "ja_agendada" };
      }
      return { ok: true, reason: "permitido" };

    case "pausar":
      if (status === "ativa" || status === "restaurada" || status === "agendada") {
        return { ok: true, reason: "permitido" };
      }
      return { ok: false, reason: `status_${status}_nao_pausavel` };

    case "retomar":
      if (status !== "pausada") return { ok: false, reason: "somente_pausada_retoma" };
      if (opts.windowEnd && opts.windowEnd.getTime() <= opts.now.getTime()) {
        return { ok: false, reason: "janela_restante_insuficiente" };
      }
      return { ok: true, reason: "permitido" };

    case "cancelar_agendamento":
      if (status !== "agendada") return { ok: false, reason: "somente_agendada_cancela" };
      return { ok: true, reason: "permitido" };

    case "encerrar":
      if (status === "ativa" || status === "restaurada" || status === "agendada" || status === "pausada") {
        return { ok: true, reason: "permitido" };
      }
      return { ok: false, reason: `status_${status}_nao_encerravel` };
  }
}

/* ------------------------------------------------------------------ */
/* CONFLITOS POR CAPACIDADE (capacidade NULL = sob consulta)           */
/* ------------------------------------------------------------------ */

export interface SlotOccupancy {
  slotNumber: number | null;
  slotName: string;
  /** NULL = sem limite configurado → "sob consulta" (nunca 0 inventado). */
  capacity: number | null;
  /** Campanhas já vinculadas ao slot com janela sobreposta (exclui a própria). */
  activeCount: number;
  names: string[];
}

export interface ConflictItem {
  slotNumber: number | null;
  slotName: string;
  capacity: number | null;
  count: number;
  state: "ok" | "conflito" | "sob_consulta";
  detail: string;
}

/**
 * Resumo de conflitos: conflito SOMENTE com capacidade configurada e
 * excedida; capacidade NULL → "sob_consulta" (não bloqueia, fica
 * registrado para revisão humana).
 */
export function slotConflictSummary(occupancy: SlotOccupancy[]): {
  ok: boolean;
  items: ConflictItem[];
} {
  const items = occupancy.map((o) => {
    if (o.capacity === null || o.capacity === undefined) {
      return {
        slotNumber: o.slotNumber,
        slotName: o.slotName,
        capacity: null,
        count: o.activeCount,
        state: "sob_consulta" as const,
        detail: `Capacidade do espaço ${o.slotNumber ?? "sem número"} não configurada — revisão humana necessária.`,
      };
    }
    if (o.activeCount >= o.capacity) {
      return {
        slotNumber: o.slotNumber,
        slotName: o.slotName,
        capacity: o.capacity,
        count: o.activeCount,
        state: "conflito" as const,
        detail: `Espaço ${o.slotNumber ?? "sem número"} ocupado (${o.activeCount}/${o.capacity}) no período: ${o.names.join(", ")}.`,
      };
    }
    return {
      slotNumber: o.slotNumber,
      slotName: o.slotName,
      capacity: o.capacity,
      count: o.activeCount,
      state: "ok" as const,
      detail: `Espaço ${o.slotNumber ?? "sem número"} com vaga (${o.activeCount}/${o.capacity}).`,
    };
  });
  return { ok: items.every((i) => i.state !== "conflito"), items };
}

/** Janelas se sobrepõem: [aS, aE] × [bS, bE] com fim exclusivo. */
export function windowsOverlap(
  aStart: Date | null,
  aEnd: Date | null,
  bStart: Date | null,
  bEnd: Date | null
): boolean {
  if (!aStart && !aEnd && !bStart && !bEnd) return true;
  const as = aStart?.getTime() ?? Number.MIN_SAFE_INTEGER;
  const ae = aEnd?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const bs = bStart?.getTime() ?? Number.MIN_SAFE_INTEGER;
  const be = bEnd?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return as < be && bs < ae;
}

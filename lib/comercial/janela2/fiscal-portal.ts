/**
 * PORTAL MÓDULO FISCAL (0039) — regras PURAS (DEV, 2027-01-01).
 * Integração Portal↔ATHUSS Fiscal. TUDO aqui é PREPARAÇÃO e conferência:
 * NENHUMA emissão/cancelamento/transmissão fiscal real acontece nesta
 * fase — o único cliente é o MOCK (marca "MOCK/SIMULATED" obrigatória).
 * Dados exclusivamente fictícios. Reutiliza as conferências REF-01..05
 * de lib/comercial/janela2/fiscal.ts (nunca duplica).
 */

import { createHash } from "node:crypto";
import {
  checkNetValues,
  checkPiAgainstFiscal,
  type InsertionOrderView,
  type FiscalDocView,
} from "@/lib/comercial/janela2/fiscal";

/** Visão fiscal da PI: contrato de conferência + competência (texto). */
export type PiFiscalView = InsertionOrderView & { competencia: string | null };

/* ------------------------------------------------------------------ */
/* PERFIL FISCAL DO ANUNCIANTE (cadastro — nunca inferir de nomes)     */
/* ------------------------------------------------------------------ */

export const REGIMES = ["mei", "simples_nacional", "presumido", "real", "imune_isento"] as const;
export type RegimeFiscal = (typeof REGIMES)[number];

export interface FiscalProfileInput {
  cnpj: string | null;
  inscricaoMunicipal: string | null;
  razaoSocial: string | null;
  regime: string | null;
  municipio: string | null;
  enderecoFiscal: string | null;
  emailFiscal: string | null;
}

export interface ProfileCheck {
  ok: boolean;
  reason: string;
}

/** Valida o PERFIL: somente dígitos do CNPJ (14) e formato — NUNCA
 *  validação de existência/situação cadastral (isso é do emissor). */
export function validarPerfilFiscal(p: FiscalProfileInput): ProfileCheck {
  const cnpj = (p.cnpj ?? "").replace(/\D/g, "");
  if (!cnpj) return { ok: false, reason: "cnpj_obrigatorio" };
  if (cnpj.length !== 14) return { ok: false, reason: "cnpj_deve_ter_14_digitos" };
  if (p.regime && !(REGIMES as readonly string[]).includes(p.regime)) {
    return { ok: false, reason: `regime_invalido:${p.regime}` };
  }
  if (p.emailFiscal && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.emailFiscal)) {
    return { ok: false, reason: "email_fiscal_invalido" };
  }
  return { ok: true, reason: "valido" };
}

/* ------------------------------------------------------------------ */
/* CHAVE DE IDEMPOTÊNCIA (anti-duplicidade PI+competência)             */
/* ------------------------------------------------------------------ */

export function fiscalEmissionDedupKey(piId: string, competencia: string | null): string {
  return `fiscal:${piId}:${(competencia ?? "").trim()}`;
}

export function chaveIdempotenciaExterna(piId: string, competencia: string | null): string {
  // Chave opaca derivada — sem PII; usada na chamada ao motor fiscal.
  return createHash("sha256")
    .update(fiscalEmissionDedupKey(piId, competencia))
    .digest("hex")
    .slice(0, 32);
}

/* ------------------------------------------------------------------ */
/* PEDIDO DE EMISSÃO (contrato do FiscalEngineAdapter — dados do PI)   */
/* ------------------------------------------------------------------ */

export interface PedidoFiscal {
  tenant_id: string;
  chave_idempotencia: string;
  dados: {
    valor_bruto_cents: number | null;
    valor_liquido_cents: number | null;
    comissao_cents: number | null;
    competencia: string | null;
    descricao: string;
    tomador_nome: string | null;
    tomador_cnpj: string | null;
  };
}

/** Monta o pedido a partir da PI (valores em centavos JÁ existentes no
 *  banco — nenhum valor é inventado aqui). */
export function buildPedidoFiscal(
  pi: PiFiscalView,
  tenantId: string,
  tomador: { nome: string | null; cnpj: string | null }
): PedidoFiscal {
  return {
    tenant_id: tenantId,
    chave_idempotencia: chaveIdempotenciaExterna(pi.id, pi.competencia ?? null),
    dados: {
      valor_bruto_cents: pi.grossCents ?? null,
      valor_liquido_cents: pi.netContractCents ?? null,
      comissao_cents: pi.commissionCents ?? null,
      competencia: pi.competencia ?? null,
      descricao: `Publicidade — ${pi.campaignName}`,
      tomador_nome: tomador.nome,
      tomador_cnpj: tomador.cnpj,
    },
  };
}

/* ------------------------------------------------------------------ */
/* CONFERÊNCIA AUTOMATIZADA (XML importado × PI) — indicativa, nunca   */
/* validação fiscal; a verdade é o ambiente oficial do emissor.        */
/* ------------------------------------------------------------------ */

export interface XmlValores {
  numero: string | null;
  serie: string | null;
  emitCnpj: string | null;
  destCnpj: string | null;
  valorBrutoCents: number | null;
  valorLiquidoCents: number | null;
  competencia: string | null;
}

const TAG = (nome: string) => new RegExp(`<${nome}>([^<]*)</${nome}>`, "i");

/**
 * Extração INDICATIVA por tags padrão (nNF, serie, emitCNPJ, destCNPJ,
 * vNF, vLiq, dCompet). Heurística de conferência — NÃO é validação
 * fiscal nem assinatura; usada apenas para apontar divergências.
 */
export function extrairValoresXml(xml: string): XmlValores {
  const t = (re: RegExp): string | null => {
    const m = re.exec(xml);
    return m ? m[1].trim() : null;
  };
  const parseCents = (v: string | null): number | null => {
    if (!v) return null;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  };
  return {
    numero: t(TAG("nNF")) ?? t(TAG("numero")),
    serie: t(TAG("serie")),
    emitCnpj: t(TAG("emitCNPJ")),
    destCnpj: t(TAG("destCNPJ")),
    valorBrutoCents: parseCents(t(TAG("vNF"))) ?? parseCents(t(TAG("vServ"))),
    valorLiquidoCents: parseCents(t(TAG("vLiq"))),
    competencia: t(TAG("dCompet")),
  };
}

export interface ConferenciaXml {
  divergencias: { codigo: string; detalhe: string }[];
  observacoes: string[];
}

/** Confere XML importado contra a PI e o perfil fiscal (REF-01..05 +
 *  valores). Divergências NUNCA são corrigidas automaticamente. */
export function conferirXmlComPi(
  xml: XmlValores,
  pi: PiFiscalView,
  perfil: { cnpj: string | null }
): ConferenciaXml {
  const divergencias: { codigo: string; detalhe: string }[] = [];
  const observacoes: string[] = [];

  const fiscal: FiscalDocView = {
    number: xml.numero ?? "",
    competencia: xml.competencia ?? null,
    grossCents: xml.valorBrutoCents ?? null,
    netFiscalCents: xml.valorLiquidoCents ?? null,
    commissionCents: null,
    issuedAt: null,
    description: null,
  };
  for (const d of checkPiAgainstFiscal(pi, fiscal)) {
    divergencias.push({
      codigo: d.code ?? "REF",
      detalhe: `${d.title ?? d.code}: ${JSON.stringify(d.detail ?? {})}`,
    });
  }
  const v = checkNetValues(pi, fiscal);
  if (v) {
    divergencias.push({ codigo: v.code ?? "REF-04", detalhe: v.title ?? "valores líquidos divergentes" });
  }
  if (xml.emitCnpj && perfil.cnpj) {
    const emit = xml.emitCnpj.replace(/\D/g, "");
    if (emit !== perfil.cnpj.replace(/\D/g, "")) {
      divergencias.push({ codigo: "REF-06", detalhe: "CNPJ emitente do XML difere do perfil fiscal" });
    }
  }
  observacoes.push(
    "Conferência INDICATIVA por extração de tags — não substitui validação fiscal do ambiente oficial nem assinatura."
  );
  return { divergencias, observacoes };
}

/* ------------------------------------------------------------------ */
/* VENCIMENTOS / PAGAMENTOS                                           */
/* ------------------------------------------------------------------ */

export type VencimentoEstado = "pendente" | "vencido" | "pago" | "sem_vencimento";

export function vencimentoStatus(dueAt: Date | null, paidAt: Date | null, now: Date): VencimentoEstado {
  if (paidAt) return "pago";
  if (!dueAt) return "sem_vencimento";
  return dueAt.getTime() < now.getTime() ? "vencido" : "pendente";
}

/* ------------------------------------------------------------------ */
/* COMPARTILHAMENTO AUTORIZADO (contador)                              */
/* ------------------------------------------------------------------ */

export interface ShareView {
  validUntil: Date | null;
  revokedAt: Date | null;
}

export function grantValido(share: ShareView, now: Date): { ok: boolean; reason: string } {
  if (share.revokedAt) return { ok: false, reason: "revogado" };
  if (share.validUntil && share.validUntil.getTime() <= now.getTime()) {
    return { ok: false, reason: "expirado" };
  }
  return { ok: true, reason: "ativo" };
}

/* ------------------------------------------------------------------ */
/* MÁQUINA DE ESTADOS DA EMISSÃO (DEV — caminho MOCK apenas)           */
/* ------------------------------------------------------------------ */

export const FISCAL_EMISSION_STATUS = [
  "preparado",
  "enviado_emissor",
  "autorizada_mock",
  "rejeitada",
  "cancelada",
  "erro",
] as const;

export type FiscalEmissionStatus = (typeof FISCAL_EMISSION_STATUS)[number];

export const FISCAL_TRANSITIONS: Record<FiscalEmissionStatus, FiscalEmissionStatus[]> = {
  preparado: ["enviado_emissor", "erro"],
  enviado_emissor: ["autorizada_mock", "rejeitada", "erro"],
  autorizada_mock: ["cancelada"],
  rejeitada: ["preparado"],
  cancelada: [],
  erro: ["preparado"],
};

export function fiscalTransitionOk(from: string, to: FiscalEmissionStatus): boolean {
  return (FISCAL_TRANSITIONS[from as FiscalEmissionStatus] ?? []).includes(to);
}

/** Resultado MOCK de emissão — espelha a semântica do MockFiscalEngine:
 *  idempotente por chave; protocolo/chave com prefixo MOCK; marca
 *  "MOCK/SIMULATED" SEMPRE presente; nenhuma chamada externa. */
export interface MockEmissionResult {
  status: "autorizada_mock" | "rejeitada";
  protocolo: string;
  chave_acesso: string;
  motivo: string | null;
  marca_mock: "MOCK/SIMULATED";
}

export function mockEmitir(pedido: PedidoFiscal, cenario: "sucesso" | "rejeicao" = "sucesso"): MockEmissionResult {
  const base = createHash("sha256").update(pedido.chave_idempotencia).digest("hex");
  if (cenario === "rejeicao") {
    return {
      status: "rejeitada",
      protocolo: `MOCK-PROT-${base.slice(0, 12)}`,
      chave_acesso: `MOCK${base.slice(0, 46)}`,
      motivo: "rejeição simulada (SIMULADO)",
      marca_mock: "MOCK/SIMULATED",
    };
  }
  return {
    status: "autorizada_mock",
    protocolo: `MOCK-PROT-${base.slice(0, 12)}`,
    chave_acesso: `MOCK${base.slice(0, 46)}`,
    motivo: null,
    marca_mock: "MOCK/SIMULATED",
  };
}

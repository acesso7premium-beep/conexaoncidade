/**
 * PRT 020 ADENDO 003 (JANELA 2) — CONFERÊNCIA DOCUMENTAL E FISCAL.
 * Divergências REF-01..REF-04 detectadas e registradas; dados originais
 * SEMPRE preservados; nada é "corrigido" automaticamente. Valores em
 * centavos inteiros; líquido contratado ≠ líquido fiscal ≠ recebido.
 */

export interface InsertionOrderView {
  id: string;
  piNumber: string;
  campaignName: string;
  advertiserName: string | null;
  agencyName: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  grossCents: number | null;
  commissionCents: number | null;
  netContractCents: number | null;
  dueDate: Date | null;
}

export interface FiscalDocView {
  number: string;
  competencia: string | null;
  issuedAt: Date | null;
  description: string | null;
  grossCents: number | null;
  netFiscalCents: number | null;
  commissionCents: number | null;
}

export interface ChannelClaim {
  source: string;
  metric: string;
  value: string;
  refDate: string | null;
}

export interface EvidenceView {
  kind: string;
  declaredAt: Date | null;
  collectedAt: Date;
}

export interface Discrepancy {
  code: string;
  severity: "alta" | "media" | "baixa";
  title: string;
  detail: Record<string, unknown>;
  conduct: string;
}

/** REF-01: nome da campanha diverge entre PI e NF. */
export function checkCampaignName(pi: InsertionOrderView, nf: FiscalDocView): Discrepancy | null {
  if (nf.description && pi.campaignName && !nf.description.toLowerCase().includes(pi.campaignName.toLowerCase())) {
    return {
      code: "REF-01",
      severity: "alta",
      title: "Divergência de nome de campanha (PI × NF)",
      detail: { pi: pi.campaignName, nf: nf.description },
      conduct:
        "Alertar divergência de nome, preservar dados originais, solicitar conferência e eventual correção pela via fiscal autorizada.",
    };
  }
  return null;
}

/** REF-02: valores de canal divergem entre fontes (nunca escolher por conta própria). */
export function checkChannelClaim(
  comprovante: ChannelClaim,
  analytics: ChannelClaim
): Discrepancy | null {
  if (comprovante.value !== analytics.value) {
    return {
      code: "REF-02",
      severity: "media",
      title: "Valores de canal divergentes entre comprovante e Analytics",
      detail: { comprovante, analytics },
      conduct:
        "Identificar valores, fontes e datas distintas; conferir qual snapshot deve ser utilizado, sem escolher por conta própria.",
    };
  }
  return null;
}

/** REF-03: captura com data fora da vigência contratada. */
export function checkEvidenceInPeriod(
  evidence: EvidenceView,
  periodEnd: Date | null
): Discrepancy | null {
  if (periodEnd && evidence.declaredAt && evidence.declaredAt.getTime() > periodEnd.getTime()) {
    return {
      code: "REF-03",
      severity: "media",
      title: "Captura fora da vigência contratada",
      detail: { declaredAt: evidence.declaredAt.toISOString(), periodEnd: periodEnd.toISOString() },
      conduct:
        "Sinalizar captura fora da vigência; preservar como evidência complementar, não como prova contemporânea do período.",
    };
  }
  return null;
}

/** REF-04: líquido contratado ≠ líquido fiscal — exibir ambos, não conciliar sozinho. */
export function checkNetValues(pi: InsertionOrderView, nf: FiscalDocView): Discrepancy | null {
  if (
    pi.netContractCents !== null &&
    nf.netFiscalCents !== null &&
    pi.netContractCents !== nf.netFiscalCents
  ) {
    return {
      code: "REF-04",
      severity: "media",
      title: "Líquido contratado ≠ líquido fiscal",
      detail: { liquidoContratado: pi.netContractCents, liquidoFiscal: nf.netFiscalCents },
      conduct:
        "Exibir ambos com rótulos distintos; não tratar automaticamente como erro nem conciliar sem documentos apropriados.",
    };
  }
  return null;
}

/** Conferência completa PI×NF (REF-01, REF-04) + valores brutos. */
export function checkPiAgainstFiscal(pi: InsertionOrderView, nf: FiscalDocView): Discrepancy[] {
  const out: Discrepancy[] = [];
  const n1 = checkCampaignName(pi, nf);
  if (n1) out.push(n1);
  const n4 = checkNetValues(pi, nf);
  if (n4) out.push(n4);
  if (pi.grossCents !== null && nf.grossCents !== null && pi.grossCents !== nf.grossCents) {
    out.push({
      code: "REF-05",
      severity: "media",
      title: "Valor bruto PI × NF divergente",
      detail: { brutoPi: pi.grossCents, brutoNf: nf.grossCents },
      conduct: "Exibir ambos; conferência humana obrigatória; nenhuma conciliação automática.",
    });
  }
  return out;
}

/** Centavos → "R$ 3.000,00" (nunca inventar valor). */
export function formatBRL(cents: number | null): string {
  if (cents === null) return "não informado";
  const v = (cents / 100).toFixed(2).replace(".", ",");
  return `R$ ${v.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Minuta de instruções de faturamento (rascunho; emissão = gate externo). */
export function billingDraft(
  pi: InsertionOrderView,
  nf: FiscalDocView | null
): { title: string; lines: string[] } {
  const lines = [
    `Campanha: ${pi.campaignName}`,
    `PI: ${pi.piNumber}${pi.advertiserName ? ` · Anunciante: ${pi.advertiserName}` : ""}${pi.agencyName ? ` · Agência: ${pi.agencyName}` : ""}`,
    `Valor bruto: ${formatBRL(pi.grossCents)} · Comissão: ${formatBRL(pi.commissionCents)} · Líquido contratado: ${formatBRL(pi.netContractCents)}`,
  ];
  if (nf) {
    lines.push(`Nota fiscal: ${nf.number} · Competência: ${nf.competencia ?? "—"} · Líquido fiscal: ${formatBRL(nf.netFiscalCents)}`);
    if (nf.netFiscalCents !== null && pi.netContractCents !== null && nf.netFiscalCents !== pi.netContractCents) {
      lines.push("ATENÇÃO: líquido contratado e líquido fiscal DIVERGEM (REF-04) — conferir antes de emitir.");
    }
  }
  lines.push(`Vencimento: ${pi.dueDate ? pi.dueDate.toLocaleDateString("pt-BR") : "—"}`);
  return { title: `Minuta de instruções de faturamento — PI ${pi.piNumber} (RASCUNHO)`, lines };
}

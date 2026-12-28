import { describe, expect, it } from "vitest";
import {
  approvalValid,
  canTransitionJob,
  claimWinner,
  jobExecutable,
  type ApprovalRow,
  type JobRow,
} from "@/lib/comercial/janela2/approvals";
import { brlToCents, extractPiSuggestions, normalizePiString } from "@/lib/comercial/janela2/ocr";

const now = new Date("2026-12-28T14:00:00-03:00");

const job: JobRow = {
  id: "j1", status: "APROVADA", kind: "gerar_pdf_comprovante",
  attempts: 0, maxAttempts: 3, leaseUntil: null, deadLetter: false,
};

const approval: ApprovalRow = {
  id: "a1", jobId: "j1", operation: "gerar_pdf_comprovante",
  status: "APROVADA", artifactHash: "abc123", scope: { campanha: "c1" },
  environment: "dev", validUntil: new Date("2026-12-29T00:00:00-03:00"), revokedAt: null,
};

describe("ADENDO 004 — aprovação é condição técnica", () => {
  it("sem aprovação: bloqueado (política humana vigente)", () => {
    expect(jobExecutable(job, null, now)).toMatchObject({ ok: false, reason: "sem_aprovacao" });
  });
  it("aprovação válida: executável", () => {
    expect(jobExecutable(job, approval, now, "abc123")).toMatchObject({ ok: true });
  });
  it("aprovação expirada bloqueia", () => {
    expect(jobExecutable(job, { ...approval, validUntil: new Date("2026-12-28T13:00:00-03:00") }, now).reason).toBe("aprovacao_invalida");
  });
  it("aprovação revogada bloqueia", () => {
    expect(jobExecutable(job, { ...approval, revokedAt: new Date("2026-12-28T12:00:00-03:00") }, now).reason).toBe("aprovacao_invalida");
  });
  it("hash divergente bloqueia (alteração exige nova aprovação)", () => {
    expect(jobExecutable(job, { ...approval, artifactHash: "outro" }, now, "abc123").reason).toBe("aprovacao_invalida");
  });
  it("lease vigente bloqueia; esgotado bloqueia; dead-letter bloqueia", () => {
    expect(jobExecutable({ ...job, leaseUntil: new Date("2026-12-28T15:00:00-03:00") }, approval, now).reason).toBe("lease_vigente");
    expect(jobExecutable({ ...job, attempts: 3 }, approval, now).reason).toBe("tentativas_esgotadas");
    expect(jobExecutable({ ...job, deadLetter: true }, approval, now).reason).toBe("dead_letter");
  });
  it("claim: exatamente um vencedor entre candidatos", () => {
    const c1 = { ...job, id: "j1" };
    const c2 = { ...job, id: "j2" };
    const { winner } = claimWinner([c1, c2], now);
    expect(winner?.id).toBe("j1");
    expect(claimWinner([], now).winner).toBeNull();
  });
  it("máquina de estados: PROPOSTA→AGUARDANDO→APROVADA→EXECUTANDO→CONCLUIDA; FALHA→REVISÃO", () => {
    expect(canTransitionJob("PROPOSTA", "AGUARDANDO_APROVACAO")).toBe(true);
    expect(canTransitionJob("PROPOSTA", "EXECUTANDO")).toBe(false);
    expect(canTransitionJob("AGUARDANDO_APROVACAO", "APROVADA")).toBe(true);
    expect(canTransitionJob("APROVADA", "EXECUTANDO")).toBe(true);
    expect(canTransitionJob("EXECUTANDO", "CONCLUIDA")).toBe(true);
    expect(canTransitionJob("FALHA", "REVISAO_NECESSARIA")).toBe(true);
    expect(canTransitionJob("CONCLUIDA", "FALHA")).toBe(false);
  });
  it("approvalValid: ambiente divergente bloqueia", () => {
    expect(approvalValid(approval, { jobId: "j1", operation: "gerar_pdf_comprovante", artifactHash: "abc123", environment: "prod", now })).toBe(false);
  });
});

describe("ADENDO 004 — OCR estruturado (dados não confiáveis)", () => {
  const amostra = [
    "PI 269.17",
    "Contrato nº 055/2024",
    "Campanha Institucional de Dezembro",
    "Valor bruto R$ 3.750,00",
    "Comissão R$ 750,00",
    "Líquido contratado R$ 3.000,00",
    "Vencimento 24/02/2026",
    "Competência: 01/2026",
    "Período 10/12/2025 a 10/01/2026",
  ].join("\n");

  it("sugere campos com evidência; valores normalizados para centavos", () => {
    const r = extractPiSuggestions(amostra);
    const pi = r.suggestions.find((s) => s.field === "pi_number");
    expect(pi?.value).toBe("269.17");
    expect(normalizePiString("269.17")).toBe("269.17");
    expect(normalizePiString(" 0269.17 ")).toBe("269.17");
    expect(brlToCents("3.750,00")).toBe(375000);
    expect(brlToCents("750,00")).toBe(75000);
    expect(brlToCents("abc")).toBeNull();
  });

  it("campos ausentes viram pendência (nunca zero fictício)", () => {
    const r = extractPiSuggestions("Sem dados.");
    expect(r.pending.length).toBeGreaterThan(0);
    expect(r.suggestions.every((s) => s.field === "datas_encontradas")).toBe(true);
  });
});

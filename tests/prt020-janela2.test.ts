import { describe, expect, it } from "vitest";
import {
  billingDraft,
  checkCampaignName,
  checkChannelClaim,
  checkEvidenceInPeriod,
  checkNetValues,
  checkPiAgainstFiscal,
  formatBRL,
  type InsertionOrderView,
  type FiscalDocView,
} from "@/lib/comercial/janela2/fiscal";
import {
  classifyEvidence,
  channelClaimLabel,
  snapshotFreezingRule,
  uniqueReachWarning,
} from "@/lib/comercial/janela2/evidence";
import { buildPdf, wrapText } from "@/lib/comercial/janela2/pdf";

/** FIXTURE SINTÉTICA (identificada) — caso de referência PI 269.17, NUNCA ativar. */
const pi269: InsertionOrderView = {
  id: "pi-269-17",
  piNumber: "269.17",
  campaignName: "Institucional de Dezembro",
  advertiserName: "Prefeitura do Município de Cotia",
  agencyName: "Verbo Comunicação",
  periodStart: new Date("2025-12-10T00:00:00-03:00"),
  periodEnd: new Date("2026-01-10T00:00:00-03:00"),
  grossCents: 375000,
  commissionCents: 75000,
  netContractCents: 300000,
  dueDate: new Date("2026-02-24T00:00:00-03:00"),
};

const nf51: FiscalDocView = {
  number: "51",
  competencia: "01/2026",
  issuedAt: new Date("2026-02-25T00:00:00-03:00"),
  description: "Campanha Maio Amarelo",
  grossCents: 300000,
  netFiscalCents: 294000,
  commissionCents: null,
};

describe("JANELA 2 — conferência fiscal (REF-01..04)", () => {
  it("REF-01: nome de campanha diverge PI × NF", () => {
    const d = checkCampaignName(pi269, nf51);
    expect(d?.code).toBe("REF-01");
    expect(d?.severity).toBe("alta");
  });

  it("REF-02: valores de canal divergentes (nunca escolher por conta própria)", () => {
    const d = checkChannelClaim(
      { source: "Comprovante", metric: "grupos WhatsApp", value: "100 grupos / +15 mil contatos", refDate: "2026-01" },
      { source: "Analytics", metric: "grupos WhatsApp", value: "200 grupos / +25 mil contatos", refDate: "2026-01" }
    );
    expect(d?.code).toBe("REF-02");
  });

  it("REF-03: captura com data declarada fora da vigência", () => {
    const d = checkEvidenceInPeriod(
      { kind: "MANUAL_DECLARADA", declaredAt: new Date("2026-02-12T10:00:00-03:00"), collectedAt: new Date("2026-02-12T10:00:00-03:00") },
      pi269.periodEnd
    );
    expect(d?.code).toBe("REF-03");
  });

  it("REF-04: líquido contratado ≠ líquido fiscal — exibir ambos, não conciliar", () => {
    const d = checkNetValues(pi269, nf51);
    expect(d?.code).toBe("REF-04");
    expect(d?.detail).toMatchObject({ liquidoContratado: 300000, liquidoFiscal: 294000 });
  });

  it("conferência completa gera REF-01 + REF-04 + REF-05 (bruto divergente)", () => {
    const list = checkPiAgainstFiscal(pi269, nf51);
    expect(list.map((d) => d.code).sort()).toEqual(["REF-01", "REF-04", "REF-05"]);
  });

  it("formatação de centavos e minuta de faturamento", () => {
    expect(formatBRL(300000)).toBe("R$ 3.000,00");
    expect(formatBRL(null)).toBe("não informado");
    const draft = billingDraft(pi269, nf51);
    expect(draft.title).toContain("RASCUNHO");
    expect(draft.lines.some((l) => l.includes("DIVERGEM (REF-04)"))).toBe(true);
    expect(draft.title).toContain("269.17");
  });
});

describe("JANELA 2 — evidências e snapshots", () => {
  it("classificação: fora da vigência sobrepõe o kind informado", () => {
    const r = classifyEvidence(
      { kind: "CONTEMPORANEA_AUTOMATICA", declaredAt: new Date("2026-02-12T10:00:00-03:00"), collectedAt: new Date() },
      pi269.periodEnd
    );
    expect(r.classification).toBe("FORA_DA_VIGENCIA");
    expect(classifyEvidence(
      { kind: "MANUAL_DECLARADA", declaredAt: new Date("2026-01-05T10:00:00-03:00"), collectedAt: new Date() },
      pi269.periodEnd
    ).classification).toBe("MANUAL_DECLARADA");
  });

  it("snapshot congelado nunca é sobrescrito", () => {
    expect(snapshotFreezingRule(true, false)).toBe("criar");
    expect(snapshotFreezingRule(false, false)).toBe("nova_versao");
    expect(snapshotFreezingRule(false, true)).toBe("bloqueado");
    expect(snapshotFreezingRule(true, true)).toBe("bloqueado");
  });

  it("público potencial ≠ alcance: rótulo com fonte/data; aviso de sobreposição", () => {
    expect(channelClaimLabel({ campaignId: null, channelId: "c1", metricValue: "100 grupos / +15 mil contatos", metricUnit: null, source: "Comprovante", refDate: "2026-01" }))
      .toContain("fonte: Comprovante");
    expect(uniqueReachWarning(["WhatsApp", "Facebook"])).toContain("não devem ser somados");
    expect(uniqueReachWarning(["WhatsApp"])).toBeNull();
  });
});

describe("JANELA 2 — PDF mínimo puro", () => {
  it("gera PDF válido com 2 páginas (A4 retrato + 16:9), acentos e JPEG", () => {
    // JPEG mínimo de 1x1 (fixture sintética)
    const jpeg = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
      0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
      0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
      0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20,
      0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27,
      0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
      0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01,
      0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04,
      0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
      0x00, 0xd2, 0xcf, 0x20, 0xff, 0xd9,
    ]);
    const pdf = buildPdf(
      [
        {
          size: { kind: "a4", orientation: "portrait" },
          texts: [
            { x: 40, y: 800, size: 16, text: "Comprovante de Veiculação — Cotia", bold: true },
            { x: 40, y: 770, size: 11, text: "Campanha: Institucional de Dezembro — PI 269.17" },
          ],
          images: [],
        },
        {
          size: { kind: "widescreen" },
          texts: [{ x: 60, y: 500, size: 12, text: "Capturas reais: WhatsApp, portal e redes — período contratado" }],
          images: [{ x: 60, y: 80, width: 320, height: 200, jpeg }],
        },
      ],
      { title: "Comprovante 269.17" }
    );
    const head = new TextDecoder().decode(pdf.subarray(0, 8));
    expect(head).toBe("%PDF-1.4");
    const text = new TextDecoder().decode(pdf);
    expect(text).toContain("/Type /Pages /Count 2");
    expect(text).toContain("startxref");
    expect(text).toContain("%%EOF");
    expect(text).toContain("Institucional");
    expect(pdf.length).toBeGreaterThan(1000);
  });

  it("wrapText respeita a largura máxima", () => {
    const lines = wrapText("Uma descrição longa de campanha institucional de dezembro", 20);
    expect(lines.every((l) => l.length <= 21)).toBe(true);
    expect(lines.join(" ")).toBe("Uma descrição longa de campanha institucional de dezembro");
  });
});

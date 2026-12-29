import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  congelarDossiePdf,
  manifestoTexto,
  type DossieEntrada,
} from "@/lib/comercial/janela2/dossie";
import { gerarQrPng, urlVerificacao, isOpaqueId } from "@/lib/comercial/janela2/qr";
import { manifestoCapturas, type CaptureResult } from "@/lib/comercial/janela2/capturas";

/**
 * PRT 020 ADENDO 012 — FASE E (A12-T25/T26/T27): dossiê congelado,
 * manifesto, QR do verificador e capturas rotuladas. Fixtures sintéticas.
 */

const entrada: DossieEntrada = {
  campanha: {
    nome: "COTIA — INSTITUCIONAL DE JANEIRO — Conexão na Cidade",
    status: "agendada",
    faseAtual: "CORTESIA",
    inicioContrato: "2026-12-31T03:00:00.000Z",
    fimContrato: "2027-01-31T03:00:00.000Z",
    exibicaoInicio: "2026-12-29T15:15:31.000Z",
    exibicaoFim: "2027-01-31T03:00:00.000Z",
  },
  pi: { piNumber: "1040.4", status: "rascunho", competencia: "JANEIRO 2027", advertiserName: "Prefeitura", agencyName: null, vehicleName: "Portal Conexão" },
  checks: [{ code: "REF-01", severity: "media", status: "pendente" }],
  metricas: {
    porFase: {
      CORTESIA: { clique: 2, render_servido: 0, impressao_visivel: 0 },
      CONTRATUAL: { clique: 1, render_servido: 0, impressao_visivel: 0 },
      HISTORICA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
      TESTE_PREVIEW: { clique: 0, render_servido: 0, impressao_visivel: 0 },
      NAO_ATRIBUIDA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    },
    ctrContratual: "N/D",
    totalValidos: 3,
  },
  capturas: [{ label: "producao-desktop", sha256: "e".repeat(64), viewport: "1440x900" }],
  lacunas: ["snapshots de canais ausentes"],
  geradoEm: "2026-12-29T20:00:00.000Z",
  identificador: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
};

describe("congelarDossiePdf — PDF real, hash do artefato (A12-T26/T27)", () => {
  it("gera PDF com estrutura válida e hash determinístico", () => {
    const { pdf, sha256 } = congelarDossiePdf(entrada);
    const head = Buffer.from(pdf.slice(0, 8)).toString("latin1");
    expect(head).toBe("%PDF-1.4");
    const tail = Buffer.from(pdf.slice(-64)).toString("latin1");
    expect(tail).toContain("%%EOF");
    expect(sha256).toHaveLength(64);
    const again = congelarDossiePdf(entrada);
    expect(again.sha256).toBe(sha256); // determinístico
  });
  it("revisão de conteúdo cria OUTRO hash (snapshot novo, nunca reescrita)", () => {
    const a = congelarDossiePdf(entrada);
    const b = congelarDossiePdf({ ...entrada, metricas: { ...entrada.metricas, totalValidos: 4 } });
    expect(a.sha256).not.toBe(b.sha256);
  });
  it("valida com pdfinfo quando disponível", () => {
    const pdfinfo = spawnSync("pdfinfo", ["-v"], { stdio: "ignore" }).status === 0;
    if (!pdfinfo) return;
    const { pdf } = congelarDossiePdf(entrada);
    const fs = require("node:fs") as typeof import("node:fs");
    const tmp = `/tmp/dossie-${Date.now()}.pdf`;
    fs.writeFileSync(tmp, Buffer.from(pdf));
    const out = spawnSync("pdfinfo", [tmp], { encoding: "utf8" });
    fs.rmSync(tmp, { force: true });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("Pages:");
  });
});

describe("manifestoTexto — manifesto SHA-256 canônico", () => {
  it("uma linha por item com hash/caminho/bytes", () => {
    const texto = manifestoTexto(
      [{ caminho: "a.pdf", sha256: "f".repeat(64), bytes: 123, descricao: "dossiê" }],
      "2026-12-29T20:00:00.000Z"
    );
    expect(texto).toContain("f".repeat(64));
    expect(texto).toContain("a.pdf  123  dossiê");
    expect(texto).toContain("snapshot CONGELADO");
  });
});

describe("qr.ts — verificador minimizado (A12-T26)", () => {
  it("URL verificadora usa id opaco validado", () => {
    expect(urlVerificacao("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe(
      "https://portal.conexaonacidade.com.br/api/v1/ads/verificacao/a1b2c3d4-e5f6-7890-abcd-ef1234567890"
    );
    expect(isOpaqueId("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe(true);
    expect(isOpaqueId("../../etc")).toBe(false);
  });
  it("gera PNG real com segno quando disponível", async () => {
    const segnoOk = spawnSync("python3", ["-c", "import segno"], { stdio: "ignore" }).status === 0;
    if (!segnoOk) return;
    const { png, sha256 } = await gerarQrPng(urlVerificacao("a1b2c3d4-e5f6-7890-abcd-ef1234567890"));
    expect(png.length).toBeGreaterThan(500);
    expect(png.subarray(0, 8).toString("latin1")).toContain("PNG");
    expect(sha256).toHaveLength(64);
  });
});

describe("manifestoCapturas — produção/DEV separados e rotulados (A12-T25)", () => {
  it("manifesto identifica ambiente, viewport e limitação", () => {
    const results: CaptureResult[] = [
      {
        target: { label: "home", url: "https://portal.conexaonacidade.com.br/", viewport: { width: 1440, height: 900 }, device: "desktop", ambiente: "producao" },
        sha256: "a".repeat(64),
        bytes: 100,
        fileName: "producao-desktop-1440x900-x.png",
        status: 200,
        capturedAt: "2026-12-29T20:00:00.000Z",
        nota: "rotação registrada como limitação",
      },
    ];
    const texto = manifestoCapturas(results);
    expect(texto).toContain("producao");
    expect(texto).toContain("1440x900");
    expect(texto).toContain("HTTP 200");
  });
});

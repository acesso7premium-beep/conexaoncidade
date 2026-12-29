import { describe, expect, it } from "vitest";
import {
  campaignVisibleInPeriod,
  countHistoryViews,
  historyViewDedupKey,
  resolveDisplayDecision,
  resolveHistoryMode,
  type DisplayControlRow,
} from "@/lib/ads/history-controls";
import {
  buildCoverageReport,
  isCompatible,
  organizePieces,
  planAdaptation,
  rationalRatio,
  type AnalyzedFile,
  type SlotFormat,
} from "@/lib/comercial/automation/pipeline";
import {
  planPipelineDecisions,
  resolveAgentPolicy,
  exceptionToReview,
} from "@/lib/comercial/automation/agent-permissions";
import { listZipEntries, extractZipEntry, ZipError } from "@/lib/comercial/automation/zip";

const now = new Date("2026-12-28T12:00:00-03:00");

describe("ADENDO 001 — controles de exibição", () => {
  const ctx = {
    page: "/tema/x",
    campaignId: "c1",
    slotNumber: 11,
    device: "desktop" as const,
    municipalitySlug: "cotia",
    miniportalSlug: null,
  };

  it("sem controle = exibe (comportamento atual preservado)", () => {
    expect(resolveDisplayDecision([], "comercial", ctx, now).display).toBe(true);
  });

  it("precedência: específico vence global; comercial×histórico independentes", () => {
    const controls: DisplayControlRow[] = [
      { scope: "global", targetKey: "", kind: "comercial", enabled: false, validFrom: null, validTo: null },
      { scope: "espaco", targetKey: "11", kind: "comercial", enabled: true, validFrom: null, validTo: null },
      { scope: "global", targetKey: "", kind: "historico", enabled: true, validFrom: null, validTo: null },
    ];
    expect(resolveDisplayDecision(controls, "comercial", ctx, now)).toMatchObject({ display: true });
    expect(resolveDisplayDecision(controls, "historico", ctx, now)).toMatchObject({ display: true });
    expect(resolveDisplayDecision(controls, "comercial", { ...ctx, slotNumber: 12 }, now)).toMatchObject({ display: false });
  });

  it("agendamento: fora da janela o controle não vale", () => {
    const controls: DisplayControlRow[] = [
      { scope: "global", targetKey: "", kind: "comercial", enabled: false, validFrom: new Date("2026-12-29T00:00:00-03:00"), validTo: null },
    ];
    expect(resolveDisplayDecision(controls, "comercial", ctx, now).display).toBe(true);
    expect(resolveDisplayDecision(controls, "comercial", ctx, new Date("2026-12-30T00:00:00-03:00")).display).toBe(false);
  });

  it("modo histórico: default original; atual/nenhuma respeitados", () => {
    expect(resolveHistoryMode([], "c1")).toBe("original");
    expect(resolveHistoryMode([{ campaignId: "c1", mode: "atual" }], "c1")).toBe("atual");
    expect(resolveHistoryMode([{ campaignId: "c1", mode: "nenhuma" }], "c1")).toBe("nenhuma");
    expect(resolveHistoryMode([{ campaignId: "c1", mode: "lixo" }], "c1")).toBe("original");
  });

  it("Anistia: restaurada exibível fora da vigência original", () => {
    const antiga = { id: "a", status: "ativa", startsAt: new Date("2025-01-01T00:00:00Z"), endsAt: new Date("2025-02-01T00:00:00Z") };
    expect(campaignVisibleInPeriod(antiga, 2026, 12)).toBe(false);
    expect(campaignVisibleInPeriod(antiga, 2025, 1)).toBe(true);
    const anistia = { id: "b", status: "restaurada", startsAt: new Date("2025-01-01T00:00:00Z"), endsAt: new Date("2025-02-01T00:00:00Z") };
    expect(campaignVisibleInPeriod(anistia, 2026, 12)).toBe(true);
  });

  it("visualizações históricas: agregado + dedup sem PII", () => {
    const key = historyViewDedupKey("c1", 11, 2026, 12, "anon-abc", "2026-12-28");
    expect(key).toBe("hv:c1:11:2026-12:anon-abc:2026-12-28");
    const rows = [
      { id: "1", campaignId: "c1", slotNumber: 11, month: 12, year: 2026, dedupKey: key },
      { id: "2", campaignId: "c1", slotNumber: 11, month: 12, year: 2026, dedupKey: null },
      { id: "3", campaignId: "c2", slotNumber: 11, month: 12, year: 2026, dedupKey: null },
    ];
    expect(countHistoryViews(rows, { campaignId: "c1", year: 2026, month: 12 })).toBe(2);
    expect(countHistoryViews(rows, {})).toBe(3);
  });
});

describe("ADENDO 002 — pipeline", () => {
  const ok: AnalyzedFile = {
    name: "banner.png", sha256: "h1", width: 2244, height: 701, frames: 1,
    bytes: 1000, advertiserGuess: "Anistia", uncertain: false,
  };
  const gif: AnalyzedFile = {
    name: "animado.gif", sha256: "h2", width: 300, height: 600, frames: 42,
    bytes: 5000, advertiserGuess: null, uncertain: false,
  };
  const duvida: AnalyzedFile = {
    name: "logo.png", sha256: "h3", width: 320, height: 50, frames: 1,
    bytes: 800, advertiserGuess: null, uncertain: true,
  };
  const formats: SlotFormat[] = [
    { slotNumber: 11, slotCode: "AD-HOME-01", width: 320, height: 100, device: "desktop" },
    { slotNumber: 17, slotCode: "AD-MOBILE-ANCHOR", width: 320, height: 50, device: "mobile" },
    { slotNumber: 5, slotCode: "AD-MEIO-01", width: 300, height: 600, device: "desktop" },
  ];

  it("razão racional e compatibilidade (3,20114:1 ≈ 3,2:1; 3:1 × 6,4:1 incompatível)", () => {
    expect(rationalRatio(2172, 724)).toEqual({ num: 3, den: 1 });
    expect(isCompatible(ok, formats[0])).toBe(true); // 2244/701 ≈ 320/100
    expect(isCompatible(gif, formats[2])).toBe(true); // 300×600 exato
    // a fonte 2172×724 (3:1) NÃO é compatível com 320×50 (6,4:1) —
    // caso documentado do PRT 017/018: letterbox como alternativa humana
    expect(isCompatible(
      { ...ok, width: 2172, height: 724 },
      formats[1]
    )).toBe(false);
  });

  it("adaptação: incerto → revisão; dimensões diferentes → letterbox (nunca corta)", () => {
    expect(planAdaptation(duvida, formats[1])).toBe("revisao");
    expect(planAdaptation(ok, formats[0])).toBe("letterbox");
    expect(planAdaptation(gif, formats[2])).toBe("exata");
  });

  it("organização: espaços únicos; incompatível/incerto vai para exceção individual", () => {
    const { organized, reviewFiles } = organizePieces(
      [ok, gif, duvida],
      [{ ...formats[0] }, { ...formats[2] }]
    );
    expect(organized.map((o) => o.slotNumber).sort((a, b) => a - b)).toEqual([5, 11]);
    expect(reviewFiles).toContain(duvida.name);
  });

  it("relatório de cobertura: ausências identificadas", () => {
    const report = buildCoverageReport(
      [ok, gif],
      formats,
      [
        { slotNumber: 11, slotCode: "AD-HOME-01", device: "desktop" },
        { slotNumber: 17, slotCode: "AD-MOBILE-ANCHOR", device: "mobile" },
        { slotNumber: 99, slotCode: "AD-INEXISTENTE", device: "desktop" },
      ]
    );
    expect(report.totalFiles).toBe(2);
    expect(report.compatible).toBe(2);
    expect(report.missingFormats.map((m) => m.slotNumber)).toContain(99);
  });
});

describe("ADENDO 002 — permissões do agente", () => {
  it("default: aprovação humana para TODAS as operações", () => {
    expect(resolveAgentPolicy([], "publicar")).toBe("aprovacao_humana");
    expect(planPipelineDecisions([], "automatico").every((p) => p.decision === "revisao_humana")).toBe(true);
  });

  it("modo MANUAL bloqueia tudo; política permanente prevalece no ASSISTIDO", () => {
    expect(planPipelineDecisions([], "manual").every((p) => p.decision === "bloqueado")).toBe(true);
    const assisted = planPipelineDecisions([{ operation: "publicar", policy: "automatico" }], "assistido");
    expect(assisted.find((p) => p.operation === "publicar")!.decision).toBe("automatico");
    expect(assisted.find((p) => p.operation === "analisar_arquivos")!.decision).toBe("revisao_humana");
  });

  it("exceção individual não bloqueia o lote", () => {
    const plan = planPipelineDecisions([{ operation: "publicar", policy: "automatico" }], "automatico");
    const exc = exceptionToReview(plan.find((p) => p.operation === "publicar")!, { conflito: "espaço 11 ocupado" });
    expect(exc.decision).toBe("revisao_humana");
    // ADENDO 012 (Fase B) adicionou 4 operações novas (classificar_pecas,
    // propor_alocacao, preservar_originais, detectar_duplicados) — 11 → 15,
    // todas com padrão aprovação humana.
    expect(plan.length).toBe(15);
  });
});

describe("ADENDO 002 — zip seguro", () => {
  it("path traversal rejeitado", () => {
    const evil = buildZip([{ name: "../etc/passwd", data: "x" }, { name: "ok.png", data: "y" }]);
    expect(() => listZipEntries(evil)).toThrow(ZipError);
  });

  it("STORE: lista e extrai", async () => {
    const zip = buildZip([
      { name: "peca1.png", data: "IMAGEM-A" },
      { name: "peca2.gif", data: "IMAGEM-B" },
    ]);
    const entries = listZipEntries(zip);
    expect(entries.map((e) => e.name)).toEqual(["peca1.png", "peca2.gif"]);
    const first = await extractZipEntry(zip, entries[0]);
    expect(new TextDecoder().decode(first)).toBe("IMAGEM-A");
  });

  it("DEFLATE: extrai conteúdo comprimido", async () => {
    const zip = await buildZipDeflate([{ name: "p.png", data: "conteudo-comprimido-123-456" }]);
    const [entry] = listZipEntries(zip);
    const out = await extractZipEntry(zip, entry);
    expect(new TextDecoder().decode(out)).toBe("conteudo-comprimido-123-456");
  });
});

// ---------- construtores de ZIP de teste ----------

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assembleZip(
  entries: { name: string; method: number; comp: Uint8Array; raw: Uint8Array; crc: number }[]
): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const local = new Uint8Array(30 + name.length + e.comp.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(8, e.method, true);
    dv.setUint32(14, e.crc, true);
    dv.setUint32(18, e.comp.length, true);
    dv.setUint32(22, e.raw.length, true);
    dv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(e.comp, 30 + name.length);
    locals.push(local);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, e.method, true);
    cv.setUint32(16, e.crc, true);
    cv.setUint32(20, e.comp.length, true);
    cv.setUint32(24, e.raw.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const total = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const l of locals) { total.set(l, p); p += l.length; }
  for (const c of centrals) { total.set(c, p); p += c.length; }
  total.set(eocd, p);
  return total;
}

function buildZip(files: { name: string; data: string }[]): Uint8Array {
  const enc = new TextEncoder();
  return assembleZip(
    files.map((f) => {
      const raw = enc.encode(f.data);
      return { name: f.name, method: 0, comp: raw, raw, crc: crc32(raw) };
    })
  );
}

async function buildZipDeflate(files: { name: string; data: string }[]): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const entries = [];
  for (const f of files) {
    const raw = enc.encode(f.data);
    const zlib = new Uint8Array(
      await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()
    );
    // raw deflate = zlib stream sem o header (2 bytes) e sem o adler32 (4 bytes)
    const comp = zlib.subarray(2, zlib.length - 4);
    entries.push({ name: f.name, method: 8, comp, raw, crc: crc32(raw) });
  }
  return assembleZip(entries);
}

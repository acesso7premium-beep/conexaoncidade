/**
 * PRT 020 ADENDO 012 — FASE E: EXECUTOR DE EVIDÊNCIAS (DEV, manual).
 * Uso: npx tsx scripts/fase-e-evidencias.ts <dir-saida>
 * 1) CAPTURAS reais (playwright, GET read-only) de páginas públicas em
 *    D/T/M — produção claramente rotulada; 2) DOSSIÊ congelado: lê a
 *    produção READ-ONLY (campanha jan2027, PI 1040.4 textual, checks
 *    REF-01..05, métricas por fase) e gera PDF + ZIP + manifesto +
 *    QR (verificador minimizado). NENHUMA escrita em produção; sem
 *    NF/fiscal gerados; sem envio. R$ 0.
 */

import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  manifestoCapturas,
  CAPTURE_NOTA,
  type CaptureResult,
  type CaptureTarget,
} from "@/lib/comercial/janela2/capturas";
import {
  congelarDossiePdf,
  manifestoTexto,
  type DossieEntrada,
  type ManifestoItem,
} from "@/lib/comercial/janela2/dossie";
import { gerarQrPng, urlVerificacao } from "@/lib/comercial/janela2/qr";
import { classifyMetricEvent, computeCtr } from "@/lib/comercial/janela2/metricas";

/**
 * Captura com playwright-core resolvido em runtime (cache local R$ 0 —
 * a lib não adiciona dependência ao app). Falha = exceção (nunca
 * fabricar screenshot).
 */
async function capturarAlvo(target: CaptureTarget, outDir: string): Promise<CaptureResult> {
  const require = createRequire(import.meta.url);
  const candidates = [
    "playwright-core",
    "/mnt/data-ssd/CFR/NOVOS-PROJETOS/PORTAL-CONEXAO-VPS18-PUBLICACAO-20261211/node_modules/playwright-core",
  ];
  // Tipo ESTRUTURAL (sem import estático — playwright-core não é
  // dependência do app; resolvido em runtime no cache local).
  type BrowserPage = {
    goto(url: string, opts: { waitUntil: string; timeout: number }): Promise<{ status(): number | null } | null>;
    waitForTimeout(ms: number): Promise<void>;
    screenshot(opts: { type: string; fullPage: boolean }): Promise<Buffer>;
  };
  type BrowserLike = {
    newPage(opts: { viewport: { width: number; height: number } }): Promise<BrowserPage>;
    close(): Promise<void>;
  };
  type ChromiumLike = {
    chromium: { launch(opts: { headless: boolean; executablePath?: string }): Promise<BrowserLike> };
  };
  let mod: ChromiumLike | null = null;
  for (const c of candidates) {
    try {
      mod = require(c) as ChromiumLike;
      break;
    } catch {
      continue;
    }
  }
  if (!mod) throw new Error("playwright-core indisponível (cache local ausente)");

  const browser = await mod.chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_PATH ||
      "/home/oem/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  });
  try {
    const page = await browser.newPage({ viewport: target.viewport });
    const response = await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const status = response?.status() ?? null;
    if (target.waitMs) await page.waitForTimeout(target.waitMs);
    const bytes = await page.screenshot({ type: "png", fullPage: false });
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const fileName = `${target.ambiente}-${target.device}-${target.viewport.width}x${target.viewport.height}-${sha256.slice(0, 12)}.png`;
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, fileName), bytes);
    return {
      target,
      sha256,
      bytes: bytes.length,
      fileName,
      status,
      capturedAt: new Date().toISOString(),
      nota: CAPTURE_NOTA,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const outDir = process.argv[2];
  if (!outDir) throw new Error("uso: npx tsx scripts/fase-e-evidencias.ts <dir-saida>");
  await mkdir(outDir, { recursive: true });

  // ---------- 1) CAPTURAS (GET read-only, produção rotulada) ----------
  const alvos = [
    { label: "producao-home", url: "https://portal.conexaonacidade.com.br/", viewport: { width: 1440, height: 900 }, device: "desktop" as const, ambiente: "producao" as const, waitMs: 1500 },
    { label: "producao-home", url: "https://portal.conexaonacidade.com.br/", viewport: { width: 834, height: 1112 }, device: "tablet" as const, ambiente: "producao" as const, waitMs: 1500 },
    { label: "producao-home", url: "https://portal.conexaonacidade.com.br/", viewport: { width: 390, height: 844 }, device: "mobile" as const, ambiente: "producao" as const, waitMs: 1500 },
    { label: "producao-catalogo", url: "https://portal.conexaonacidade.com.br/publicidade", viewport: { width: 1440, height: 900 }, device: "desktop" as const, ambiente: "producao" as const, waitMs: 1000 },
  ];
  const capturesDir = path.join(outDir, "capturas");
  const results = [];
  for (const alvo of alvos) {
    try {
      results.push(await capturarAlvo(alvo, capturesDir));
      console.log(`CAPTURA OK: ${alvo.label} ${alvo.device} ${alvo.viewport.width}x${alvo.viewport.height}`);
    } catch (e) {
      console.log(`CAPTURA BLOQUEADA (honesto): ${alvo.label} ${alvo.device} — ${e instanceof Error ? e.message : "erro"}`);
    }
  }
  await writeFile(path.join(capturesDir, "MANIFESTO-CAPTURAS.txt"), manifestoCapturas(results));

  // ---------- 2) DOSSIÊ (leitura READ-ONLY da produção) ----------
  // IMPORTANTE: produção ainda não tem 0037/0038 — lemos SOMENTE colunas
  // que existem lá (SQL explícito); métricas de beacon = lacuna honesta
  // até o release aplicar as migrações.
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL ausente — aponte para a produção (somente leitura)");
  const janRows = await db.execute(
    sql`SELECT id, name, status, starts_at, ends_at, display_starts_at, display_ends_at FROM ad_campaigns WHERE name LIKE ${"%INSTITUCIONAL DE JANEIRO%"} LIMIT 1`
  );
  const janRow = janRows[0] as { id: string; name: string; status: string; starts_at: Date | null; ends_at: Date | null; display_starts_at: Date | null; display_ends_at: Date | null } | undefined;
  if (!janRow) throw new Error("campanha jan2027 não encontrada");
  const jan = {
    id: janRow.id,
    name: janRow.name,
    status: janRow.status,
    startsAt: janRow.starts_at ? new Date(janRow.starts_at) : null,
    endsAt: janRow.ends_at ? new Date(janRow.ends_at) : null,
    displayStartsAt: janRow.display_starts_at ? new Date(janRow.display_starts_at) : null,
    displayEndsAt: janRow.display_ends_at ? new Date(janRow.display_ends_at) : null,
  };
  const piRows = await db.execute(
    sql`SELECT pi_number, status, competencia, advertiser_name, agency_name, vehicle_name FROM insertion_orders WHERE pi_number = ${"1040.4"} LIMIT 1`
  );
  const piRow = piRows[0] as { pi_number: string; status: string; competencia: string | null; advertiser_name: string | null; agency_name: string | null; vehicle_name: string | null } | undefined;
  const checkRows = await db.execute(
    sql`SELECT code, severity, status FROM documentary_checks ORDER BY created_at DESC LIMIT 20`
  );
  const checks = (checkRows as unknown as Array<{ code: string; severity: string; status: string }>).map((c) => ({ code: c.code, severity: c.severity, status: c.status }));
  const redirectRows = await db.execute(
    sql`SELECT id, peca, slot, class, occurred_at FROM redirect_events ORDER BY occurred_at DESC LIMIT 20000`
  );
  const redirects = redirectRows as unknown as Array<{ id: string; peca: string | null; slot: number | null; class: string; occurred_at: Date }>;

  const janWindow = { startsAt: jan.startsAt, endsAt: jan.endsAt, displayStartsAt: jan.displayStartsAt };
  const porFase = {
    CORTESIA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    CONTRATUAL: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    HISTORICA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    TESTE_PREVIEW: { clique: 0, render_servido: 0, impressao_visivel: 0 },
    NAO_ATRIBUIDA: { clique: 0, render_servido: 0, impressao_visivel: 0 },
  } as Record<string, { clique: number; render_servido: number; impressao_visivel: number }>;
  // Beacon de render/impressão ainda não existe em produção (0038) —
  // contagem somente dos cliques reais do redirect + nota de lacuna.
  for (const r of redirects) {
    const c = classifyMetricEvent(
      { kind: "clique", campaignId: jan.id, pieceRef: r.peca, slotNumber: r.slot, surface: "redirect", device: null, citySlug: null, source: "redirect", dedupKey: r.id, occurredAt: new Date(r.occurred_at), isTest: r.class === "teste", invalidInteraction: false },
      janWindow
    );
    if (!c.excluded) porFase[c.phase].clique += 1;
  }
  const ctr = computeCtr(porFase.CONTRATUAL.clique, porFase.CONTRATUAL.impressao_visivel);
  const totalValidos = Object.values(porFase).reduce((s, m) => s + m.clique + m.render_servido + m.impressao_visivel, 0);

  const identificador = randomUUID();
  const entrada: DossieEntrada = {
    campanha: {
      nome: jan.name,
      status: String(jan.status),
      faseAtual: "conforme timestamp real (ver métricas por fase)",
      inicioContrato: jan.startsAt ? jan.startsAt.toISOString() : null,
      fimContrato: jan.endsAt ? jan.endsAt.toISOString() : null,
      exibicaoInicio: jan.displayStartsAt ? jan.displayStartsAt.toISOString() : null,
      exibicaoFim: jan.displayEndsAt ? jan.displayEndsAt.toISOString() : null,
    },
    pi: piRow
      ? { piNumber: piRow.pi_number, status: piRow.status, competencia: piRow.competencia, advertiserName: piRow.advertiser_name, agencyName: piRow.agency_name, vehicleName: piRow.vehicle_name }
      : null,
    checks,
    metricas: { porFase, ctrContratual: ctr, totalValidos },
    capturas: results.map((r) => ({ label: `${r.target.ambiente}-${r.target.device}`, sha256: r.sha256, viewport: `${r.target.viewport.width}x${r.target.viewport.height}` })),
    lacunas: [
      "snapshots de canais: nenhum coletado até o momento (lacuna documental)",
      "capturas podem não conter a peça jan2027 (rotação — limitação registrada)",
      "VEJAI: acesso pendente (J1/TKS) — atribuição segue pelo portal",
      "beacon de render/impressão (0038) ainda não aplicado em produção — apenas cliques reais do redirect contados",
    ],
    geradoEm: new Date().toISOString(),
    identificador,
  };

  const { pdf, sha256 } = congelarDossiePdf(entrada);
  const pdfPath = path.join(outDir, `dossie-jan2027-${sha256.slice(0, 16)}.pdf`);
  await writeFile(pdfPath, Buffer.from(pdf));

  // QR do verificador (identificador opaco — o congelamento definitivo no
  // release persiste o reportDraft com ESTE mesmo id).
  const qr = await gerarQrPng(urlVerificacao(identificador));
  const qrPath = path.join(outDir, "qr-verificador.png");
  await writeFile(qrPath, qr.png);

  // ZIP + manifesto SHA-256
  const itens: ManifestoItem[] = [];
  for (const file of [pdfPath, qrPath]) {
    const bytes = await readFile(file);
    itens.push({ caminho: path.basename(file), sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length, descricao: file.includes("qr") ? "QR do verificador (id opaco)" : "Dossiê PDF congelado" });
  }
  for (const r of results) {
    const bytes = await readFile(path.join(capturesDir, r.fileName));
    itens.push({ caminho: `capturas/${r.fileName}`, sha256: r.sha256, bytes: bytes.length, descricao: `Captura ${r.target.ambiente} ${r.target.device} (GET público)` });
  }
  const manifesto = manifestoTexto(itens, new Date().toISOString());
  const manifestoTxt = path.join(outDir, "MANIFESTO-SHA256.txt");
  await writeFile(manifestoTxt, manifesto);
  itens.push({ caminho: "MANIFESTO-SHA256.txt", sha256: createHash("sha256").update(manifesto).digest("hex"), bytes: Buffer.byteLength(manifesto), descricao: "Manifesto SHA-256 do pacote" });

  const zipName = `dossie-jan2027-${sha256.slice(0, 16)}.zip`;
  const zipPath = path.join(outDir, zipName);
  // zip com caminhos RELATIVOS preservados (confere com o manifesto).
  execFileSync("zip", ["-r", zipPath, ...itens.map((i) => i.caminho)], { cwd: outDir });
  await writeFile(path.join(outDir, "IDENTIFICADOR-OPACO.txt"), `id opaco do snapshot congelado: ${identificador}\nurl verificadora: ${urlVerificacao(identificador)}\n(persistir o reportDraft com este id no release — Fase F)\n`);

  console.log(`PDF: ${path.basename(pdfPath)} sha256 ${sha256}`);
  console.log(`QR: qr-verificador.png sha256 ${qr.sha256}`);
  console.log(`ZIP: ${zipName}`);
  console.log(`IDENTIFICADOR: ${identificador}`);
  console.log("Nenhuma escrita em produção; nenhum envio; nenhum NF gerado.");
}

main().catch((e) => {
  console.error("FASE E falhou:", e instanceof Error ? e.message : e);
  process.exit(1);
});

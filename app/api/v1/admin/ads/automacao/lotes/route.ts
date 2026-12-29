import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import {
  adImportLotes,
  adAgentOperations,
  adAgentPermissions,
  adCampaignAutomation,
  adSlotConfigs,
} from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  listZipEntries,
  extractZipEntry,
  IMPORTABLE_EXTENSIONS,
  MAX_ZIP_ENTRIES,
  ZipError,
} from "@/lib/comercial/automation/zip";
import {
  buildCoverageReport,
  isCompatible,
  type AnalyzedFile,
  type SlotFormat,
} from "@/lib/comercial/automation/pipeline";
import { planPipelineDecisions, resolveAgentPolicy } from "@/lib/comercial/automation/agent-permissions";
import { validateUpload, MAX_UPLOAD_BYTES } from "@/lib/comercial/upload-validation";
import {
  magicMime,
  mimeMismatch,
  zipBombRisk,
  zipTotalOverCap,
  dedupBySha256,
  classifyForFormat,
  buildAllocationProposal,
  type PieceFile,
  type SlotFormatView,
} from "@/lib/comercial/janela2/ingestao";
import {
  generatePreviews,
  privateLoteDir,
  runFfprobe,
  type PreviewTarget,
} from "@/lib/comercial/janela2/previews";

const IMAGE_MIME = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/gif", ".gif"],
  ["image/webp", ".webp"],
]);

const MAX_PREVIEW_PIECES = 6; // peças com previews por lote (limite duro)

/**
 * PRT 020 ADENDO 002 — IMPORTAÇÃO EM LOTE (modo automático).
 * Analisa imagens/GIF (sharp: dimensões, frames) e zips (leitor seguro),
 * identifica espaços compatíveis, gera relatório de cobertura e registra
 * TODAS as operações. Peças incertas/incompatíveis/em conflito vão
 * SOMENTE para revisão humana — o restante segue. Nada é publicado nem
 * modificado sem política automática do Super Admin; originais nunca
 * são substituídos (análise é somente leitura).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para importar lotes.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const campaignId = String(form.get("campaign_id") ?? "").trim();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!campaignId || files.length === 0 || files.length > MAX_ZIP_ENTRIES) {
    return adminRedirect(`/redacao/visibility/publicidade-controle?erro=${encodeURIComponent("Campanha inválida ou nenhum arquivo (máx. 200).")}`);
  }

  // modo da campanha: MANUAL = automação bloqueada (apenas análise)
  const autom = await db.query.adCampaignAutomation.findFirst({
    where: (t, { eq }) => eq(t.campaignId, campaignId),
  });
  const campaignMode = (autom?.mode ?? "manual") as "manual" | "assistido" | "automatico";
  const permissions = await db.query.adAgentPermissions.findMany();
  const plan = planPipelineDecisions(
    permissions.map((p) => ({ operation: p.operation, policy: p.policy })),
    campaignMode
  );
  const autoOk = (op: (typeof plan)[number]["operation"]) =>
    plan.find((p) => p.operation === op)?.decision === "automatico";

  // 1) análise dos arquivos recebidos (somente leitura dos originais)
  const sharp = (await import("sharp")).default;
  const inventory: Record<string, unknown>[] = [];
  const analyzed: AnalyzedFile[] = [];
  const originals = new Map<string, { name: string; bytes: Uint8Array; sha256: string }>();
  const ops: { operation: string; decision: string; detail: Record<string, unknown> }[] = [];
  let zipTotalUncompressed = 0;

  for (const file of files) {
    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
    const buf = new Uint8Array(await file.arrayBuffer());
    const sha256 = createHash("sha256").update(Buffer.from(buf)).digest("hex");
    const sizeBytes = file.size;
    const detected = magicMime(buf);
    const mimeCheck = mimeMismatch(ext, detected);
    const entry: Record<string, unknown> = {
      nome: file.name,
      sha256,
      bytes: sizeBytes,
      tipo: file.type || ext,
      mime_detectado: detected ?? null,
      mime_divergente: mimeCheck.mismatch,
    };

    if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
      entry.analise = "tamanho_invalido";
      ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: "tamanho_invalido" } });
      inventory.push(entry);
      continue;
    }

    if (ext === ".zip" || file.type === "application/zip") {
      // leitor ZIP seguro: lista + extrai (sem executar nada), com
      // proteção contra zip bomb por RAZÃO de compressão e TOTAL do lote.
      try {
        const entries = listZipEntries(buf);
        const inside: Record<string, unknown>[] = [];
        for (const ze of entries) {
          const zext = ze.name.includes(".") ? ze.name.slice(ze.name.lastIndexOf(".")).toLowerCase() : "";
          if (!IMPORTABLE_EXTENSIONS.has(zext)) {
            inside.push({ nome: ze.name, analise: "extensao_nao_suportada" });
            ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: ze.name, motivo: "extensao_nao_suportada" } });
            continue;
          }
          const bomb = zipBombRisk(ze.compressedSize, ze.uncompressedSize);
          const totalCheck = zipTotalOverCap(zipTotalUncompressed, ze.uncompressedSize);
          if (bomb.bomb || totalCheck.over) {
            const motivo = bomb.bomb ? bomb.reason : totalCheck.reason;
            inside.push({ nome: ze.name, analise: `zip_bomb:${motivo}` });
            ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: ze.name, motivo } });
            continue;
          }
          zipTotalUncompressed += ze.uncompressedSize;
          const data = await extractZipEntry(buf, ze);
          const zsha = createHash("sha256").update(Buffer.from(data)).digest("hex");
          originals.set(ze.name, { name: ze.name, bytes: data, sha256: zsha });
          const meta = await analyzeMedia(data, zext, sharp, ze.name);
          inside.push({ nome: ze.name, ...meta });
          if (meta.analisado) {
            analyzed.push(meta.file as AnalyzedFile);
          } else {
            ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: ze.name, motivo: meta.motivo } });
          }
        }
        entry.analise = "zip";
        entry.arquivos = inside;
        entry.total_descompactado = zipTotalUncompressed;
      } catch (e) {
        const msg = e instanceof ZipError ? e.message : "zip_invalido";
        entry.analise = `erro:${msg}`;
        ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: msg } });
      }
      inventory.push(entry);
      continue;
    }

    if (!IMPORTABLE_EXTENSIONS.has(ext)) {
      entry.analise = "extensao_nao_suportada";
      ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: "extensao_nao_suportada" } });
      inventory.push(entry);
      continue;
    }

    if (!detected) {
      entry.analise = "mime_nao_reconhecido";
      ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: "mime_nao_reconhecido" } });
      inventory.push(entry);
      continue;
    }

    const isVideo = detected === "video/mp4" || detected === "video/webm";
    if (!isVideo) {
      const check = validateUpload({ filename: file.name, mime: detected, sizeBytes });
      if (!check.ok) {
        entry.analise = check.reason;
        ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: check.reason } });
        inventory.push(entry);
        continue;
      }
    }

    originals.set(file.name, { name: file.name, bytes: buf, sha256 });
    const meta = await analyzeMedia(buf, ext, sharp, file.name);
    Object.assign(entry, meta);
    if (meta.analisado) analyzed.push(meta.file as AnalyzedFile);
    else ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: meta.motivo } });
    inventory.push(entry);
  }

  // 2) identificação de anunciante (heurística: só com confiança)
  const confident = analyzed.filter((f) => !f.uncertain);
  const uncertain = analyzed.filter((f) => f.uncertain);
  if (uncertain.length > 0) {
    ops.push({
      operation: "identificar_anunciante",
      decision: "revisao_humana",
      detail: { arquivos: uncertain.map((f) => f.name), motivo: "texto/logo/anunciante não identificados com confiança" },
    });
  }

  // 3) identificação de espaços compatíveis + relatório de cobertura
  const slots = await db.query.adSlots.findMany({ where: (t, { isNotNull }) => isNotNull(t.number) });
  const formats: SlotFormat[] = slots.flatMap((s) =>
    ["desktop", "tablet", "mobile"].flatMap((device) => {
      const sizes = device === "desktop" ? s.desktopSizes : device === "tablet" ? s.tabletSizes : s.mobileSizes;
      return (sizes ?? []).map((dim) => {
        const [w, h] = dim.split(/x/i).map((n) => parseInt(n, 10));
        return w && h ? { slotNumber: s.number as number, slotCode: s.code, width: w, height: h, device } : null;
      }).filter(Boolean) as SlotFormat[];
    })
  );
  const report = buildCoverageReport(
    confident.length > 0 ? confident : analyzed,
    formats,
    slots
      .filter((s) => (s.active ?? true))
      .flatMap((s) =>
        ["desktop", "tablet", "mobile"].flatMap((device) => {
          const sizes = device === "desktop" ? s.desktopSizes : device === "tablet" ? s.tabletSizes : s.mobileSizes;
          return (sizes ?? []).map((dim) => {
            const [w, h] = dim.split(/x/i).map((n) => parseInt(n, 10));
            return w && h ? { slotNumber: s.number as number, slotCode: s.code, device } : null;
          }).filter(Boolean) as { slotNumber: number; slotCode: string; device: string }[];
        })
      )
  );

  // 3b) DEDUP por SHA-256 (duplicatas listadas; mantidas uma vez)
  const { unique, duplicates } = dedupBySha256(analyzed.map((f) => ({ name: f.name, sha256: f.sha256 })));
  const uniqueNames = new Set(unique.map((u) => u.name));
  const analyzedUnique = analyzed.filter((f) => uniqueNames.has(f.name));
  if (duplicates.length > 0) {
    ops.push({
      operation: "detectar_duplicados",
      decision: "revisao_humana",
      detail: { duplicatas: duplicates },
    });
  }

  // 3c) CLASSIFICAÇÃO peça×formato (método explícito + confiança) e
  // PROPOSTA de alocação por slot permanente (sugestão SEM vínculo).
  const formatViews: SlotFormatView[] = slots.flatMap((s) =>
    ["desktop", "tablet", "mobile"].flatMap((device) => {
      const sizes = device === "desktop" ? s.desktopSizes : device === "tablet" ? s.tabletSizes : s.mobileSizes;
      return (sizes ?? []).map((dim) => {
        const [w, h] = dim.split(/x/i).map((n) => parseInt(n, 10));
        return w && h
          ? { slotNumber: s.number as number, slotCode: s.code, slotName: s.name, device, width: w, height: h } as SlotFormatView
          : null;
      }).filter(Boolean) as SlotFormatView[];
    })
  );
  const configs = await db.query.adSlotConfigs.findMany();
  const capacityBySlot = new Map<number, number | null>();
  for (const cfg of configs) {
    const slot = slots.find((s) => s.id === cfg.slotId);
    if (slot?.number != null) capacityBySlot.set(slot.number, cfg.capacity);
  }
  const pieceFiles: PieceFile[] = analyzedUnique.map((f) => ({
    name: f.name,
    sha256: f.sha256,
    width: f.width,
    height: f.height,
    frames: f.frames,
    animated: f.frames > 1,
    mime: null,
    bytes: f.bytes,
  }));
  const proposals = buildAllocationProposal(pieceFiles, formatViews, capacityBySlot, {
    windowNote: "Sugestão SEM vínculo — aprovação humana obrigatória.",
  });
  const classifications = pieceFiles.flatMap((f) =>
    formatViews.map((v) => classifyForFormat(f, v)).filter((c) => c.kind !== "incompativel")
  );
  const requiresHumanCount = proposals.filter((p) => p.requiresHuman).length;
  ops.push({
    operation: "classificar_pecas",
    decision: autoOk("classificar_pecas") ? "automatico" : "revisao_humana",
    detail: { classificadas: classifications.length, exigem_humano: requiresHumanCount },
  });
  ops.push({
    operation: "propor_alocacao",
    decision: autoOk("propor_alocacao") ? "automatico" : "revisao_humana",
    detail: { propostas: proposals.length, exigem_humano: requiresHumanCount },
  });
  // 4) decisões por operação (políticas permanentes)
  const opDecisions = [
    { operation: "analisar_arquivos" as const, detail: { arquivos: inventory.length } },
    { operation: "identificar_espacos" as const, detail: { organizados: report.organized } },
    { operation: "gerar_adaptacoes" as const, detail: { letterbox: report.organized.filter((o) => confident.find((f) => f.name === o.file)?.width !== undefined) } },
    { operation: "gerar_previews" as const, detail: { excecoes: report.reviewExceptions } },
    { operation: "organizar_espacos" as const, detail: { conflitos: report.conflicts, ausentes: report.missingFormats } },
    { operation: "arquivar_acervo" as const, detail: { ano: null, mes: null, mensagem: "agendado para o acervo após publicação autorizada" } },
  ].map(({ operation, detail }) => ({
    operation,
    decision: autoOk(operation) ? ("automatico" as const) : ("revisao_humana" as const),
    detail,
  }));
  const allOps = [...ops, ...opDecisions].map((o) => ({
    ...o,
    decision: o.decision === "automatico" ? ("automatico" as const) : ("revisao_humana" as const),
  }));

  // 5) persistência do lote + originais privados + previews rotulados
  const loteId = randomUUID();
  const loteDir = privateLoteDir(loteId);
  const originaisDir = path.join(loteDir, "originais");
  const previewsDir = path.join(loteDir, "previews");
  const manifestoOriginais: { nome: string; sha256: string; bytes: number }[] = [];
  try {
    await mkdir(originaisDir, { recursive: true });
    for (const orig of originals.values()) {
      const ext = orig.name.includes(".") ? orig.name.slice(orig.name.lastIndexOf(".")).toLowerCase() : ".bin";
      await writeFile(path.join(originaisDir, `${orig.sha256}${ext}`), Buffer.from(orig.bytes));
      manifestoOriginais.push({ nome: orig.name, sha256: orig.sha256, bytes: orig.bytes.length });
    }
  } catch (e) {
    ops.push({
      operation: "preservar_originais",
      decision: "revisao_humana",
      detail: { motivo: e instanceof Error ? e.message : "gravacao_falhou" },
    });
  }

  const previewManifestos: unknown[] = [];
  const previewPieces = proposals
    .filter((p) => p.best && p.best.kind !== "incompativel" && p.best.kind !== "incompativel_agencia")
    .slice(0, MAX_PREVIEW_PIECES);
  for (const p of previewPieces) {
    const orig = [...originals.values()].find((o) => o.name === p.file);
    const file = analyzedUnique.find((f) => f.name === p.file);
    const slotRow = slots.find((s) => s.number === p.best?.slotNumber);
    if (!orig || !file || !p.best || !slotRow) continue;
    const targets: PreviewTarget[] = [];
    for (const device of ["desktop", "tablet", "mobile"] as const) {
      const sizes = device === "desktop" ? slotRow.desktopSizes : device === "tablet" ? slotRow.tabletSizes : slotRow.mobileSizes;
      const first = (sizes ?? [])[0];
      if (first) {
        const [w, h] = first.split(/x/i).map((n) => parseInt(n, 10));
        if (w && h) targets.push({ label: device, width: w, height: h });
      }
    }
    if (targets.length === 0) continue;
    try {
      const ext = orig.name.includes(".") ? orig.name.slice(orig.name.lastIndexOf(".")).toLowerCase() : "";
      const manifest = await generatePreviews(
        Buffer.from(orig.bytes),
        { format: ext.slice(1) || "png", animated: file.frames > 1, width: file.width, height: file.height },
        targets,
        previewsDir,
        { sha256: orig.sha256, name: orig.name }
      );
      manifest.loteId = loteId;
      previewManifestos.push(manifest);
    } catch (e) {
      ops.push({
        operation: "gerar_previews",
        decision: "revisao_humana",
        detail: { file: p.file, motivo: e instanceof Error ? e.message : "preview_falhou" },
      });
    }
  }
  if (previewManifestos.length > 0) {
    ops.push({
      operation: "gerar_previews",
      decision: autoOk("gerar_previews") ? "automatico" : "revisao_humana",
      detail: { gerados: previewManifestos.length },
    });
  }

  const [lote] = await db
    .insert(adImportLotes)
    .values({
      id: loteId,
      status: uncertain.length > 0 || report.reviewExceptions > 0 || report.missingFormats.length > 0 ? "revisao" : "processado",
      files: { campanha: campaignId, inventario: inventory, manifesto_originais: manifestoOriginais },
      report: {
        cobertura: report,
        decisoes: plan.map((p) => ({ operacao: p.operation, decisao: p.decision })),
        dedup: duplicates,
        classificacoes: classifications.slice(0, 500),
        propostas: proposals.slice(0, 200),
        previews: previewManifestos,
      },
      createdBy: session.userId,
    })
    .returning({ id: adImportLotes.id });

  for (const o of allOps) {
    await db.insert(adAgentOperations).values({
      loteId: lote.id,
      operation: o.operation,
      decision: o.decision,
      detail: o.detail,
    });
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "lote_importacao",
    resourceId: lote.id,
    action: `importar:${files.length}:${campaignMode}`,
    delta: {
      total: inventory.length,
      organizadas: report.organized.length,
      excecoes: report.reviewExceptions,
      ausentes: report.missingFormats.length,
    },
    origin: "web",
  });

  return adminRedirect(
    `/redacao/visibility/ingestao?lote=${lote.id}&ok=${encodeURIComponent(
      `Lote analisado: ${report.organized.length} organizada(s), ${proposals.length} proposta(s) de alocação (${requiresHumanCount} exigem humano), ${previewManifestos.length} peça(s) com previews rotulados, ${duplicates.length} duplicata(s) detectada(s).`
    )}`
  );
}

/** Análise de mídia (sharp/ffprobe): dimensões reais + frames/animação —
 * somente leitura. Vídeos: ffprobe com timeout; análise exige revisão
 * humana por política (vídeos nunca são vinculados automaticamente). */
async function analyzeMedia(
  data: Uint8Array,
  ext: string,
  sharp: typeof import("sharp").default,
  name: string
) {
  const sha256 = createHash("sha256").update(Buffer.from(data)).digest("hex");
  const detected = magicMime(data);
  const mimeCheck = mimeMismatch(ext, detected);
  try {
    if (ext === ".mp4" || ext === ".webm") {
      const probe = await probeVideo(data, ext);
      const file: AnalyzedFile = {
        name,
        sha256,
        width: probe.width,
        height: probe.height,
        frames: 2,
        bytes: data.length,
        advertiserGuess: null,
        uncertain: true,
      };
      return {
        analisado: true,
        largura: probe.width,
        altura: probe.height,
        duracao_s: probe.duration,
        codec: probe.codec,
        animacao: true,
        file,
        mime_divergente: mimeCheck.mismatch,
      };
    }
    const img = sharp(Buffer.from(data));
    const meta = await img.metadata();
    if (!meta.width || !meta.height) return { analisado: false, motivo: "dimensoes_indisponiveis" };
    let frames = 1;
    if (ext === ".gif" && meta.pages) frames = Math.max(1, meta.pages);
    const file: AnalyzedFile = {
      name,
      sha256,
      width: meta.width,
      height: meta.height,
      frames,
      bytes: data.length,
      advertiserGuess: null,
      uncertain: true, // identificação de anunciante exige revisão humana (regra do adendo)
    };
    return {
      analisado: true,
      largura: meta.width,
      altura: meta.height,
      frames,
      formato: meta.format,
      animacao: frames > 1,
      file,
      mime_divergente: mimeCheck.mismatch,
    };
  } catch {
    return { analisado: false, motivo: "decodificacao_falhou" };
  }
}

/** ffprobe em arquivo temporário (timeout 15s) — nunca exposto ao público. */
async function probeVideo(data: Uint8Array, ext: string): Promise<{ width: number; height: number; duration: number | null; codec: string | null }> {
  const dir = await import("node:fs/promises").then((fs) => fs.mkdtemp(path.join(tmpdir(), "probe-ad012-")));
  const file = path.join(dir, `video${ext}`);
  try {
    await writeFile(file, Buffer.from(data));
    const { stdout } = await runFfprobe([
      "-show_entries", "format=duration:stream=codec_type,codec_name,width,height",
      "-of", "json",
      file,
    ]);
    const parsed = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    };
    const videoStream = (parsed.streams ?? []).find((s) => s.codec_type === "video");
    return {
      width: videoStream?.width ?? 0,
      height: videoStream?.height ?? 0,
      duration: parsed.format?.duration ? Number(parsed.format.duration) : null,
      codec: videoStream?.codec_name ?? null,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => null);
  }
}

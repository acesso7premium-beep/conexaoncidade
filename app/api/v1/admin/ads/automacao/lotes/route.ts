import { createHash } from "node:crypto";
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

const IMAGE_MIME = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/gif", ".gif"],
  ["image/webp", ".webp"],
]);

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
  const ops: { operation: string; decision: string; detail: Record<string, unknown> }[] = [];

  for (const file of files) {
    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
    const sha256 = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
    const sizeBytes = file.size;
    const entry: Record<string, unknown> = { nome: file.name, sha256, bytes: sizeBytes, tipo: file.type || ext };

    if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
      entry.analise = "tamanho_invalido";
      ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: "tamanho_invalido" } });
      inventory.push(entry);
      continue;
    }

    if (ext === ".zip" || file.type === "application/zip") {
      // leitor ZIP seguro: lista + extrai (sem executar nada)
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const entries = listZipEntries(buf);
        const inside: Record<string, unknown>[] = [];
        for (const ze of entries) {
          const zext = ze.name.includes(".") ? ze.name.slice(ze.name.lastIndexOf(".")).toLowerCase() : "";
          if (!IMPORTABLE_EXTENSIONS.has(zext)) {
            inside.push({ nome: ze.name, analise: "extensao_nao_suportada" });
            ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: ze.name, motivo: "extensao_nao_suportada" } });
            continue;
          }
          const data = await extractZipEntry(buf, ze);
          const meta = await analyzeMedia(data, zext, sharp);
          inside.push({ nome: ze.name, ...meta });
          if (meta.analisado) {
            analyzed.push(meta.file as AnalyzedFile);
          } else {
            ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: ze.name, motivo: meta.motivo } });
          }
        }
        entry.analise = "zip";
        entry.arquivos = inside;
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

    const check = validateUpload({ filename: file.name, mime: file.type || IMAGE_MIME.get(file.type) || "application/octet-stream", sizeBytes });
    if (!check.ok) {
      entry.analise = check.reason;
      ops.push({ operation: "analisar_arquivos", decision: "revisao_humana", detail: { file: file.name, motivo: check.reason } });
      inventory.push(entry);
      continue;
    }

    const meta = await analyzeMedia(new Uint8Array(await file.arrayBuffer()), ext, sharp);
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

  // 5) persistência do lote + log imutável de operações
  const [lote] = await db
    .insert(adImportLotes)
    .values({
      status: uncertain.length > 0 || report.reviewExceptions > 0 || report.missingFormats.length > 0 ? "revisao" : "processado",
      files: { campanha: campaignId, inventario: inventory },
      report: {
        cobertura: report,
        decisoes: plan.map((p) => ({ operacao: p.operation, decisao: p.decision })),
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
    `/redacao/visibility/publicidade-controle?ok=${encodeURIComponent(
      `Lote analisado: ${report.organized.length} peça(s) organizadas, ${report.reviewExceptions + report.missingFormats.length} exceção(ões) para revisão humana.`
    )}`
  );
}

/** Análise de mídia (sharp): dimensões reais + frames (GIF) — somente leitura. */
async function analyzeMedia(data: Uint8Array, ext: string, sharp: typeof import("sharp").default) {
  try {
    if (ext === ".mp4" || ext === ".webm") {
      return { analisado: false, motivo: "video_requer_analise_humana_local" };
    }
    const img = sharp(Buffer.from(data));
    const meta = await img.metadata();
    if (!meta.width || !meta.height) return { analisado: false, motivo: "dimensoes_indisponiveis" };
    let frames = 1;
    if (ext === ".gif" && meta.pages) frames = Math.max(1, meta.pages);
    const file: AnalyzedFile = {
      name: `mem:${meta.width}x${meta.height}`,
      sha256: "",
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
      file,
    };
  } catch {
    return { analisado: false, motivo: "decodificacao_falhou" };
  }
}

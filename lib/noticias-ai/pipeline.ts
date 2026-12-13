import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import {
  articleSnapshots,
  editorialQueue,
  importItems,
  importJobs,
  radarItems,
  sources,
} from "@/lib/db/schema/editorial";
import { validatePublicHttpUrl } from "@/lib/noticias-ai/ssrf";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { detectInput } from "@/lib/noticias-ai/detect";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { auditEditorial } from "@/lib/editorial/audit";
import { validateNewsImportPayload } from "@/lib/editorial/validate";
import { sanitizeEditorialHtml, stripWidgetNoise } from "@/lib/editorial/sanitize";
import { shouldAutoApprove } from "@/lib/editorial/audit";
import { slugify, type ArticleInput } from "@/lib/services/article-service";
import { importAndAutoApprove } from "@/lib/editorial/autoapprove";

/**
 * PIPELINE ÚNICO (seção 3 do Notícias AI) — TODAS as entradas convergem:
 * ENTRADA → DETECÇÃO → EXTRAÇÃO → SNAPSHOT → NORMALIZAÇÃO → VALIDAÇÃO
 * → AUDITORIA → DEDUPLICAÇÃO → FILA EDITORIAL → PUBLICAÇÃO.
 * Nada aqui inventa dado ausente (seções 20/38/67).
 */

export interface PipelineResult {
  queueItemId?: string;
  articleId?: string | null;
  status: string;
  errors?: { field: string; message: string }[];
  audit?: { criticalCount: number; alertCount: number };
  detectedType?: string;
}

const FETCH_HEADERS = {
  "User-Agent": "ConexaoEditorial/1.0 (+https://portal.conexaonacidade.com.br)",
  Accept: "text/html,application/xhtml+xml",
};

/** Busca a página com segurança SSRF, timeout e limite de tamanho. */
export async function fetchPageSafe(url: string): Promise<string> {
  const validated = await validatePublicHttpUrl(url);
  const response = await fetch(validated.toString(), {
    signal: AbortSignal.timeout(20_000),
    headers: FETCH_HEADERS,
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
    throw new Error("A URL não é uma página HTML.");
  }
  const body = await response.text();
  if (body.length > 2_000_000) throw new Error("Página muito grande (limite de segurança).");
  return body;
}

function inputHash(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Cria o snapshot da fonte (seção 19) — nunca publicado como notícia. */
async function createSnapshot(params: {
  sourceId: string | null;
  radarItemId?: string | null;
  url: string;
  title: string | null;
  originalPublishedAt: string | null;
  contentHtml: string | null;
  images: { url: string; alt?: string | null }[];
  metadata: Record<string, unknown>;
}): Promise<string> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const hash = createHash("sha256")
    .update(`${params.url}|${params.title ?? ""}|${params.contentHtml ?? ""}`)
    .digest("hex");
  const inserted = await db
    .insert(articleSnapshots)
    .values({
      sourceId: params.sourceId,
      radarItemId: params.radarItemId,
      url: params.url,
      title: params.title,
      originalPublishedAt: params.originalPublishedAt
        ? new Date(params.originalPublishedAt)
        : null,
      htmlText: params.contentHtml,
      contentHash: hash,
      metadata: params.metadata,
      images: params.images,
    })
    .onConflictDoNothing({ target: [articleSnapshots.url, articleSnapshots.contentHash] })
    .returning({ id: articleSnapshots.id });

  const insertedRows = Array.isArray(inserted) ? inserted : [inserted];
  if (insertedRows[0]?.id) return insertedRows[0].id;
  const existing = await db.query.articleSnapshots.findFirst({
    where: and(eq(articleSnapshots.url, params.url), eq(articleSnapshots.contentHash, hash)),
  });
  return existing!.id;
}

/**
 * PROCESSAR ENTRADA (texto/URL/lote/JSON) — fluxo único do pipeline.
 * Modo "preview": NÃO publica — cria item na fila com auditoria para a
 * redação decidir (ou autoaprovar quando a fonte permitir — seção 46).
 */
export async function processEditorialInput(params: {
  input: string;
  actorId?: string | null;
  sourceId?: string | null;
  autoApprove?: boolean;
}): Promise<PipelineResult> {
  const db = getDb();
  if (!db) return { status: "erro", errors: [{ field: "_", message: "Banco indisponível." }] };

  const detection = detectInput(params.input);
  if (detection.type === "vazio") {
    return { status: "erro", errors: [{ field: "_", message: detection.message }] };
  }

  // LOTE: processa cada item isoladamente (seção 22 — falha isolada)
  if (detection.type === "lote") {
    const job = await createBatchJob(params.actorId, detection.urls!);
    const results = await Promise.allSettled(
      detection.urls!.map(async (url, index) => {
        const itemRows = await db
          .insert(importItems)
          .values({ jobId: job.id, position: index + 1, input: url })
          .returning({ id: importItems.id });
        const itemId = itemRows[0].id;
        try {
          await db
            .update(importItems)
            .set({ status: "processando" })
            .where(eq(importItems.id, itemId));
          const result = await processEditorialInput({
            input: url,
            actorId: params.actorId,
            sourceId: params.sourceId,
            autoApprove: params.autoApprove,
          });
          await db
            .update(importItems)
            .set({
              status: result.status === "erro" ? "erro" : "auditada",
              queueItemId: result.queueItemId ?? null,
              error: result.errors?.map((e) => e.message).join(" ") ?? null,
            })
            .where(eq(importItems.id, itemId));
          return { position: index + 1, ...result };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Erro desconhecido";
          await db
            .update(importItems)
            .set({ status: "erro", error: message })
            .where(eq(importItems.id, itemId));
          return { position: index + 1, status: "erro", errors: [{ field: "_", message }] };
        }
      })
    );
    return {
      status: "ok",
      detectedType: "lote",
      audit: { criticalCount: 0, alertCount: 0 },
      errors: results
        .filter((r) => r.status === "rejected")
        .map(() => ({ field: "_", message: "Falha interna no processamento do lote." })),
    };
  }

  // JSON: validação clara por item (seções 23/24)
  if (detection.type === "json") {
    const validation = validateNewsImportPayload(detection.json);
    if (!validation.ok) {
      return {
        status: "bloqueada",
        detectedType: "json",
        errors: validation.errors.map((e) => ({ field: e.path, message: e.message })),
      };
    }
    const noticias = (detection.json as { noticias: { slug: string; titulo: string }[] }).noticias;
    const first = noticias[0];
    const queueItem = await db
      .insert(editorialQueue)
      .values({
        entryType: "json",
        status: "aguardando_revisao",
        title: first.titulo,
        detectedType: "json",
        inputHash: inputHash(params.input),
        normalizedInput: detection.json as Record<string, unknown>,
      })
      .returning({ id: editorialQueue.id });
    return { queueItemId: queueItem[0].id, status: "aguardando_revisao", detectedType: "json" };
  }

  // URL ÚNICA: extração → snapshot → normalização → auditoria
  if (detection.type === "url") {
    const url = detection.urls![0];
    try {
      const html = await fetchPageSafe(url);
      const extracted = extractFromHtml(html, url);
      if (!extracted.title) {
        return { status: "erro", detectedType: "url", errors: [{ field: "title", message: "Título não localizado na página." }] };
      }
      const snapshotId = await createSnapshot({
        sourceId: params.sourceId ?? null,
        url,
        title: extracted.title ?? null,
        originalPublishedAt: extracted.originalPublishedAt ?? null,
        contentHtml: extracted.contentHtml,
        images: extracted.images,
        metadata: { siteName: extracted.siteName, author: extracted.author, description: extracted.description },
      });

      const duplicate = await findDuplicateArticle({ url, title: extracted.title });

      // Normalização para o padrão Conexão (conteúdo sanitizado na entrada;
      // F2: rótulos de widgets de acessibilidade dos sites-fonte descartados)
      const content = extracted.contentHtml
        ? stripWidgetNoise(sanitizeEditorialHtml(extracted.contentHtml))
        : "<p>Conteúdo a ser apurado pela redação.</p>";

      const normalizedInput: ArticleInput = {
        title: extracted.title,
        slug: slugify(extracted.title).slice(0, 100),
        subtitle: extracted.excerpt?.slice(0, 300) ?? null,
        content,
        fonte: extracted.siteName ?? "Fonte externa",
        originalUrl: url,
        originalPublishedAt: extracted.originalPublishedAt ?? null,
        imageHero: extracted.imageUrl ?? null,
        imageCard: extracted.imageUrl ?? null,
        imageAlt: extracted.imageUrl ? `Imagem: ${extracted.title}` : null,
        galleryImages: extracted.images.slice(0, 8).map((img) => ({ url: img.url })),
      };

      const audit = auditEditorial({
        hasSource: Boolean(params.sourceId) || Boolean(extracted.siteName),
        originalPublishedAt: extracted.originalPublishedAt,
        title: extracted.title,
        content,
        originalLength: extracted.contentHtml?.length ?? null,
        imageBelongsToArticle: true,
        hasImage: Boolean(extracted.imageUrl),
        categoryValid: true,
        tags: [],
        seoMetaDescription: extracted.description,
        seoMetaTitle: null,
        htmlHasScript: /<script/i.test(html),
        duplicate: Boolean(duplicate),
        excerpt: extracted.excerpt,
      });

      const source = params.sourceId
        ? await db.query.sources.findFirst({ where: eq(sources.id, params.sourceId) })
        : null;
      void source;
      const mode = source?.publicationMode ?? "manual";

      // Autoaprovação (seções 45-47): apenas auditoria perfeita, com fonte.
      if (params.autoApprove && shouldAutoApprove(mode, audit) && !duplicate) {
        const publishResult = await autoApproveFromPipeline({
          sourceId: params.sourceId ?? null,
          snapshotId,
          normalizedInput,
          title: extracted.title ?? "",
          url: url ?? null,
        });
        return {
          status: publishResult.ok ? "publicada" : "erro",
          articleId: publishResult.articleId,
          detectedType: "url",
          audit: { criticalCount: audit.criticalCount, alertCount: audit.alertCount },
          errors: publishResult.ok ? undefined : [{ field: "_", message: publishResult.error ?? "Falha ao publicar." }],
        };
      }

      const queueItemRows = await db
        .insert(editorialQueue)
        .values({
          entryType: "url",
          status: audit.approved ? "aguardando_revisao" : "bloqueada",
          sourceId: params.sourceId,
          snapshotId,
          title: extracted.title ?? null,
          url,
          detectedType: "url",
          normalizedInput: normalizedInput as unknown as Record<string, unknown>,
          auditResult: audit as unknown as Record<string, unknown>,
          errors: audit.approved
            ? null
            : audit.items
                .filter((i) => i.verdict === "erro_critico")
                .map((i) => ({ field: i.rule, message: i.message })),
          inputHash: inputHash(params.input),
        })
        .returning({ id: editorialQueue.id });

      return {
        queueItemId: queueItemRows[0].id,
        status: audit.approved ? "aguardando_revisao" : "bloqueada",
        detectedType: "url",
        audit: { criticalCount: audit.criticalCount, alertCount: audit.alertCount },
      };
    } catch (error) {
      return {
        status: "erro",
        detectedType: "url",
        errors: [{ field: "_", message: error instanceof Error ? error.message : "Falha ao acessar a URL." }],
      };
    }
  }

  // TEXTO: entra na fila para a redação estruturar (a IA não inventa fatos)
  const queueItem = await db
    .insert(editorialQueue)
    .values({
      entryType: "ai_texto",
      status: "aguardando_revisao",
      title: detection.lines?.[0]?.slice(0, 120) ?? null,
      detectedType: "texto",
      normalizedInput: { textoOriginal: params.input },
      inputHash: inputHash(params.input),
    })
    .returning({ id: editorialQueue.id });

  return {
    queueItemId: queueItem[0].id,
    status: "aguardando_revisao",
    detectedType: "texto",
  };
}

/** Cria o job de lote e seus itens (seções 21/59). */
async function createBatchJob(actorId: string | null | undefined, urls: string[]) {
  const db = getDb()!;
  const [job] = await db
    .insert(importJobs)
    .values({ kind: "lote", total: urls.length, createdBy: actorId ?? null })
    .returning({ id: importJobs.id });
  return job;
}

/** Autoaprovação a partir do pipeline (fonte autoaprovada + auditoria perfeita). */
async function autoApproveFromPipeline(params: {
  sourceId: string | null;
  snapshotId: string;
  normalizedInput: ArticleInput;
  title: string;
  url: string;
}): Promise<{ ok: boolean; articleId?: string; error?: string }> {
  const result = await importAndAutoApprove({
    sourceId: params.sourceId,
    snapshotId: params.snapshotId,
    normalizedInput: params.normalizedInput,
    title: params.title,
    url: params.url,
  });
  return { ok: result.ok, articleId: result.articleId, error: result.reason };
}

export { shouldAutoApprove } from "@/lib/editorial/audit";

// Re-exporta para o radar (fluxo único — seção 3).
export async function getQueueItem(queueItemId: string) {
  const db = getDb();
  if (!db) return null;
  return db.query.editorialQueue.findFirst({ where: eq(editorialQueue.id, queueItemId) });
}

export { radarItems };

/**
 * NETWORK — Conexão Clipping (C7 §27/§28).
 *
 * Registro de publicações vinculadas a releases, com evidências e
 * status completo. Entrega de release ≠ publicação realizada (nunca
 * confundir). Sem inventar audiência.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clippingRecords, type clippingStatus } from "@/lib/db/schema/journalistic";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantNotFoundError } from "@/lib/network/guards";

export interface RecordClippingInput {
  releaseId: string;
  institutionId: string;
  departmentId?: string | null;
  publisherId?: string | null;
  journalistId?: string | null;
  title?: string | null;
  url?: string | null;
  publishedAt?: Date | null;
  evidence?: Record<string, unknown>;
  source: "manual" | "webhook" | "rss" | "api" | "url_registrada";
  status?: (typeof clippingStatus.enumValues)[number];
}

export async function recordClipping(input: RecordClippingInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(clippingRecords)
    .values({
      releaseId: input.releaseId,
      institutionId: input.institutionId,
      departmentId: input.departmentId ?? null,
      publisherId: input.publisherId ?? null,
      journalistId: input.journalistId ?? null,
      title: input.title ?? null,
      url: input.url ?? null,
      publishedAt: input.publishedAt ?? null,
      evidence: input.evidence ?? null,
      source: input.source,
      status: input.status ?? "publicado",
    })
    .returning({ id: clippingRecords.id });
  await writeAuditEvent({
    resource: "clipping",
    resourceId: row.id,
    action: "registrado",
    delta: { releaseId: input.releaseId, source: input.source, status: input.status ?? "publicado" },
  });
  return { id: row.id };
}

/** Atualiza o status de um registro de clipping (ex.: confirmação de URL). */
export async function updateClippingStatus(
  id: string,
  status: (typeof clippingStatus.enumValues)[number]
): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const row = await db.query.clippingRecords.findFirst({ where: eq(clippingRecords.id, id) });
  if (!row) throw new TenantNotFoundError();
  await db.update(clippingRecords).set({ status }).where(eq(clippingRecords.id, id));
  await writeAuditEvent({ resource: "clipping", resourceId: id, action: "status_atualizado", delta: { status } });
}

/** Relatório por release: publicações confirmadas e evidências. */
export async function clippingReport(releaseId: string): Promise<{
  releaseId: string;
  total: number;
  publicados: number;
  registros: Array<Record<string, unknown>>;
}> {
  const db = getDb();
  if (!db) return { releaseId, total: 0, publicados: 0, registros: [] };
  const rows = await db
    .select()
    .from(clippingRecords)
    .where(eq(clippingRecords.releaseId, releaseId));
  const publicados = rows.filter((r) =>
    ["publicado", "corrigido", "publicacao_pendente_verificacao"].includes(r.status)
  ).length;
  return {
    releaseId,
    total: rows.length,
    publicados,
    registros: rows.map((r) => ({
      id: r.id,
      title: r.title,
      url: r.url,
      publishedAt: r.publishedAt,
      source: r.source,
      status: r.status,
      identifiedAt: r.identifiedAt,
    })),
  };
}

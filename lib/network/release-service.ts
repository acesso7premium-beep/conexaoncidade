/**
 * NETWORK — Serviço de releases (C4 §13/§14).
 *
 * Regras: texto original da fonte PRESERVADO INTEGRALMENTE (body_original
 * nunca é alterado); correções/reescritas criam VERSÕES com histórico;
 * embargo é obrigatório (material embargado nunca é exposto/entregue
 * antes de embargoUntil); aprovação exige responsável autorizado da
 * instituição; revogação impede envios futuros.
 */
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  pressReleases,
  releaseVersions,
  type releaseStatus,
} from "@/lib/db/schema/journalistic";
import { getTenantContext } from "@/lib/network/tenant-context";
import { TenantForbiddenError, TenantNotFoundError } from "@/lib/network/guards";
import { writeAuditEvent } from "@/lib/network/audit";

export interface CreateReleaseInput {
  institutionId: string;
  departmentId?: string | null;
  authorUserId?: string | null;
  territoryId?: string | null;
  title: string;
  subtitle?: string | null;
  body: string;
  categories?: string[];
  tags?: string[];
  credits?: string | null;
  rights?: string | null;
  source?: string | null;
  contacts?: Record<string, string>;
  embargoUntil?: Date | null;
  scheduledAt?: Date | null;
  publishAt?: Date | null;
}

/** Um release embargado não pode ser distribuído nem exposto. */
export function isEmbargoed(release: { embargoUntil: Date | null }): boolean {
  return Boolean(release.embargoUntil && release.embargoUntil.getTime() > Date.now());
}

export async function createRelease(input: CreateReleaseInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [created] = await db
    .insert(pressReleases)
    .values({
      institutionId: input.institutionId,
      departmentId: input.departmentId ?? null,
      authorUserId: input.authorUserId ?? null,
      territoryId: input.territoryId ?? null,
      title: input.title,
      subtitle: input.subtitle ?? null,
      bodyOriginal: input.body,
      status: input.embargoUntil ? "embargado" : "rascunho",
      embargoUntil: input.embargoUntil ?? null,
      scheduledAt: input.scheduledAt ?? null,
      publishAt: input.publishAt ?? null,
      categories: input.categories ?? null,
      tags: input.tags ?? null,
      credits: input.credits ?? null,
      rights: input.rights ?? null,
      source: input.source ?? null,
      contacts: input.contacts ?? null,
      currentVersion: 1,
    })
    .returning({ id: pressReleases.id });
  await db.insert(releaseVersions).values({
    releaseId: created.id,
    version: 1,
    title: input.title,
    subtitle: input.subtitle ?? null,
    body: input.body,
    changeNote: "Texto original da fonte (v1).",
    authorUserId: input.authorUserId ?? null,
  });
  await writeAuditEvent({
    resource: "press_release",
    resourceId: created.id,
    action: "criado",
    delta: { institutionId: input.institutionId, title: input.title, status: input.embargoUntil ? "embargado" : "rascunho" },
  });
  return { id: created.id };
}

/** Cria nova versão (correção) — o original permanece intacto em body_original. */
export async function addReleaseVersion(
  releaseId: string,
  input: { title: string; subtitle?: string | null; body: string; changeNote?: string | null; authorUserId?: string | null }
): Promise<{ version: number }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.id, releaseId),
  });
  if (!release) throw new TenantNotFoundError();
  const next = release.currentVersion + 1;
  await db.insert(releaseVersions).values({
    releaseId,
    version: next,
    title: input.title,
    subtitle: input.subtitle ?? null,
    body: input.body,
    changeNote: input.changeNote ?? null,
    authorUserId: input.authorUserId ?? null,
  });
  await db.update(pressReleases)
    .set({
      currentVersion: next,
      title: input.title,
      status: release.status === "distribuido" ? "corrigido" : release.status,
    })
    .where(eq(pressReleases.id, releaseId));
  await writeAuditEvent({
    resource: "press_release",
    resourceId: releaseId,
    action: "versao_adicionada",
    delta: { version: next, changeNote: input.changeNote ?? null },
  });
  return { version: next };
}

/**
 * Aprova um release. Exige contexto de tenant ativo e autoria/membership
 * institucional validada pelo chamador (guards) — aqui aplica as regras
 * de negócio: embargo vigente impede aprovação para distribuição.
 */
export async function approveRelease(
  releaseId: string,
  approverUserId: string
): Promise<{ status: (typeof releaseStatus.enumValues)[number] }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const ctx = getTenantContext();
  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.id, releaseId),
  });
  if (!release) throw new TenantNotFoundError();
  if (release.status === "revogado") throw new TenantForbiddenError("Release revogado não pode ser aprovado.");
  if (isEmbargoed(release)) {
    // Embargado pode ser aprovado (preparado), mas NUNCA distribuído até o embargo vencer.
    await db.update(pressReleases).set({ status: "embargado", approverUserId }).where(eq(pressReleases.id, releaseId));
    await writeAuditEvent({ resource: "press_release", resourceId: releaseId, action: "aprovado_sob_embargo", delta: { approverUserId } });
    return { status: "embargado" };
  }
  const next: (typeof releaseStatus.enumValues)[number] = release.scheduledAt ? "agendado" : "aprovado";
  await db.update(pressReleases).set({ status: next, approverUserId }).where(eq(pressReleases.id, releaseId));
  await writeAuditEvent({ resource: "press_release", resourceId: releaseId, action: "aprovado", delta: { approverUserId, next } });
  void ctx;
  return { status: next };
}

/** Revoga um release: impede envios futuros e exposição pública. */
export async function revokeRelease(releaseId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.id, releaseId),
  });
  if (!release) throw new TenantNotFoundError();
  await db.update(pressReleases).set({ status: "revogado" }).where(eq(pressReleases.id, releaseId));
  await writeAuditEvent({ resource: "press_release", resourceId: releaseId, action: "revogado" });
}

/** Releases visíveis para um destinatário (embargo respeitado). */
export async function listVisibleReleases(limit = 50): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(pressReleases)
    .where(eq(pressReleases.status, "distribuido"));
  // Embargo é regra de negócio — aplicada explicitamente (nunca expor embargado).
  return rows
    .filter((r) => !isEmbargoed(r))
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      institutionId: r.institutionId,
      departmentId: r.departmentId,
      territoryId: r.territoryId,
      title: r.title,
      subtitle: r.subtitle,
      categories: r.categories,
      tags: r.tags,
      distributedAt: r.distributedAt,
      currentVersion: r.currentVersion,
    }));
}

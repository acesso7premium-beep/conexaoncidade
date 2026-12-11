/**
 * NETWORK — Provisionamento dos 4 ativos digitais (D1 §07).
 *
 * AUTOMÁTICO · IDEMPOTENTE · AUDITÁVEL · REVERSÍVEL · template-based.
 * Sem duplicação de contas; ativação pública exige aceite das regras
 * (termos versionados); miniportal ganha veículo próprio (publisher
 * kind miniportal) para integrar o iPortal.news; privacidade §10
 * aplicada na geração da identidade (nunca dados pessoais).
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  brands,
  publishers,
  sites,
  tenantUsers,
} from "@/lib/db/schema/network";
import { users } from "@/lib/db/schema/community";
import { generateAvailableBrand } from "@/lib/network/brand-generator";
import { assertNoPersonalData, generatePublicSlug } from "@/lib/network/privacy";
import { writeAuditEvent } from "@/lib/network/audit";
import { canOperate } from "@/lib/network/rbac";
import { TenantNotFoundError, TenantForbiddenError } from "@/lib/network/guards";

export const ASSET_KINDS = ["miniportal", "achadinhos", "vejai", "blog"] as const;
export const ASSET_TERMS_VERSION = "regras-ativos-v1";

export const ASSET_LABELS: Record<(typeof ASSET_KINDS)[number], string> = {
  miniportal: "Miniportal de notícias",
  achadinhos: "Achadinhos",
  vejai: "Site pessoal Vejaí",
  blog: "Blog de monetização",
};

export interface ProvisionResult {
  tenantId: string;
  userId: string;
  created: Array<{ kind: (typeof ASSET_KINDS)[number]; siteId: string }>;
  existing: Array<{ kind: (typeof ASSET_KINDS)[number]; siteId: string }>;
}

/**
 * Provisiona os 4 ativos de um participante (idempotente).
 * Requer membership `participante` no tenant (validado pelo chamador
 * via guards; aqui revalidado contra o banco).
 */
export async function provisionFourAssets(
  userId: string,
  tenantId: string
): Promise<ProvisionResult> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new TenantNotFoundError();

  const membership = await db.query.tenantUsers.findFirst({
    where: and(eq(tenantUsers.userId, userId), eq(tenantUsers.tenantId, tenantId)),
  });
  const isParticipant = membership?.roleKey === "participante";
  const isPrivileged = membership && ["superadmin", "admin_nacional", "admin_franquia", "admin_municipal"].includes(membership.roleKey);
  if (!isParticipant && !isPrivileged) {
    throw new TenantForbiddenError("Apenas participantes (ou administradores) recebem os 4 ativos.");
  }
  if (!canOperate("participante", "site", "create") && !isPrivileged) {
    throw new TenantForbiddenError("Papel sem permissão de criação de ativos.");
  }

  const result: ProvisionResult = { tenantId, userId, created: [], existing: [] };

  for (const kind of ASSET_KINDS) {
    const existente = await db.query.sites.findFirst({
      where: and(eq(sites.ownerUserId, userId), eq(sites.kind, kind), eq(sites.tenantId, tenantId)),
    });
    if (existente) {
      result.existing.push({ kind, siteId: existente.id });
      continue;
    }

    let publicIdentity: Record<string, unknown>;
    let name: string;
    if (kind === "miniportal") {
      const brand = await generateAvailableBrand(result.created.length);
      // PRIVACIDADE §10: validação pré-criação — sem dados pessoais.
      assertNoPersonalData(
        { brand: brand.name, slogan: brand.slogan, slug: brand.slug },
        { name: user.name, email: user.email }
      );
      publicIdentity = {
        brand: brand.name,
        slogan: brand.slogan,
        palette: brand.palette,
        categories: brand.categories,
        description: brand.description,
      };
      name = brand.name;
    } else {
      publicIdentity = { palette: { primary: "#0E7490" } };
      name = `${ASSET_LABELS[kind]} — ${result.created.length + 1}`;
    }

    const [site] = await db
      .insert(sites)
      .values({
        tenantId,
        ownerUserId: userId,
        kind,
        name,
        slug: generatePublicSlug(10), // slug aleatório (anti-PII)
        publicIdentity,
        status: "rascunho",
        featureFlags: {},
      })
      .returning({ id: sites.id });

    if (kind === "miniportal") {
      // Miniportal integra o iPortal.news como veículo próprio do participante.
      const [pub] = await db
        .insert(publishers)
        .values({
          name: `${publicIdentity.brand as string} (miniportal)`,
          slug: `miniportal-${site.id.slice(0, 8)}`,
          kind: "miniportal",
          tenantId,
          status: "rascunho",
        })
        .returning({ id: publishers.id });
      await db.update(sites).set({ publisherId: pub.id }).where(eq(sites.id, site.id));
      await db
        .insert(brands)
        .values({
          name: publicIdentity.brand as string,
          slug: generatePublicSlug(10),
          slogan: publicIdentity.slogan as string,
          palette: publicIdentity.palette as Record<string, unknown>,
          categories: (publicIdentity.categories as string[]) ?? [],
          ownerUserId: userId,
          siteId: site.id,
          generatedBy: "assistente-mock-v1",
        })
        .onConflictDoNothing();
    }

    result.created.push({ kind, siteId: site.id });
    await writeAuditEvent({
      actorUserId: userId,
      tenantId,
      resource: "site",
      resourceId: site.id,
      action: "provisionado",
      delta: { kind, asset: ASSET_LABELS[kind] },
    });
  }

  return result;
}

/**
 * Ativação pública de um ativo — exige aceite das regras (versão
 * registrada) e identidade sem dados pessoais.
 */
export async function activateAsset(
  siteId: string,
  userId: string,
  termsVersion: string
): Promise<{ activatedAt: Date }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const site = await db.query.sites.findFirst({ where: eq(sites.id, siteId) });
  if (!site) throw new TenantNotFoundError();
  if (site.ownerUserId !== userId) throw new TenantNotFoundError(); // anti-enumeração
  if (termsVersion !== ASSET_TERMS_VERSION) {
    throw new TenantForbiddenError("Versão das regras não reconhecida — aceite atualizado exigido.");
  }
  const owner = await db.query.users.findFirst({ where: eq(users.id, userId) });
  assertNoPersonalData(site.publicIdentity, { name: owner?.name, email: owner?.email });
  await db.update(sites).set({ status: "ativo", activatedAt: new Date(), termsVersion }).where(eq(sites.id, siteId));
  await writeAuditEvent({
    actorUserId: userId,
    tenantId: site.tenantId,
    resource: "site",
    resourceId: siteId,
    action: "ativado",
    delta: { termsVersion },
  });
  return { activatedAt: new Date() };
}

/** Desativação (REVERSÍVEL — soft archive; histórico preservado). */
export async function archiveAsset(siteId: string, userId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const site = await db.query.sites.findFirst({ where: eq(sites.id, siteId) });
  if (!site) throw new TenantNotFoundError();
  if (site.ownerUserId !== userId) throw new TenantNotFoundError();
  await db.update(sites).set({ status: "arquivado" }).where(eq(sites.id, siteId));
  await writeAuditEvent({
    actorUserId: userId,
    tenantId: site.tenantId,
    resource: "site",
    resourceId: siteId,
    action: "arquivado",
  });
}

/** Ativos do usuário (painel do participante — dados do PRÓPRIO dono). */
export async function listUserAssets(userId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.select().from(sites).where(eq(sites.ownerUserId, userId));
  return rows.map((s) => ({
    id: s.id,
    kind: s.kind,
    name: s.name,
    slug: s.slug,
    status: s.status,
    activatedAt: s.activatedAt,
    termsVersion: s.termsVersion,
    publicIdentity: s.publicIdentity,
  }));
}

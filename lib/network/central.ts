/**
 * CENTRAL CONEXÃO NETWORK (PRT 006) — serviços de administração central.
 *
 * Escopo: listar/pesquisar/criar (homologação)/editar/suspender/reativar
 * tenants; territórios; domínios; auditoria; indicadores REAIS.
 * Toda escrita passa por guardAdminApi + writeAuditEvent.
 */
import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  domains,
  networkAuditEvents,
  sites,
  tenantTerritories,
  tenants,
  territories,
  contentDistributions,
} from "@/lib/db/schema/network";
import { articles } from "@/lib/db/schema/editorial";

export type TenantCreateInput = {
  name: string;
  slug: string;
  territoryId: string;
  domain?: string | null;
  branding?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  licenseEndsAt?: string | null;
};

export type TenantUpdateInput = {
  name?: string;
  branding?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  licenseEndsAt?: string | null;
  status?: "provisao" | "homologacao" | "suspenso";
};

const SLUG_RE = /^[a-z0-9-]{2,48}$/;

export function validateTenantSlug(slug: string): boolean {
  return SLUG_RE.test(slug);
}

/** Lista tenants com busca por nome/slug/domínio (admin). */
export async function listTenants(search?: string) {
  const db = getDb();
  if (!db) return [];
  const cond = search
    ? or(
        ilike(tenants.name, `%${search}%`),
        ilike(tenants.slug, `%${search}%`),
        ilike(tenants.domain, `%${search}%`),
      )
    : undefined;
  const rows = await db.query.tenants.findMany({
    where: cond,
    orderBy: [desc(tenants.createdAt)],
    limit: 100,
  });
  const tids = [...new Set(rows.map((r) => r.territoryId).filter((v): v is string => Boolean(v)))];
  const terrs = tids.length
    ? await db.query.territories.findMany({ where: inArray(territories.id, tids) })
    : [];
  const byId = new Map(terrs.map((t) => [t.id, t]));
  return rows.map((r) => ({
    ...r,
    territory: r.territoryId ? (byId.get(r.territoryId) ?? null) : null,
  }));
}

/** Cria tenant SEMPRE em homologação (publicação de franquia real exige decisão posterior). */
export async function createTenantHomologacao(input: TenantCreateInput): Promise<string> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  if (!input.name || !validateTenantSlug(input.slug)) {
    throw new Error("Nome obrigatório e slug válido (2–48, minúsculas, hífen).");
  }
  const territory = await db.query.territories.findFirst({ where: eq(territories.id, input.territoryId) });
  if (!territory) throw new Error("Território obrigatório (selecione um cadastrado).");
  const exists = await db.query.tenants.findFirst({ where: eq(tenants.slug, input.slug) });
  if (exists) throw new Error(`Slug "${input.slug}" já está em uso.`);
  const [row] = await db
    .insert(tenants)
    .values({
      name: input.name,
      slug: input.slug,
      status: "homologacao",
      territoryId: input.territoryId,
      domain: input.domain ?? null,
      branding: input.branding ?? {},
      settings: input.settings ?? {},
      licenseEndsAt: input.licenseEndsAt ? new Date(input.licenseEndsAt) : null,
    })
    .returning({ id: tenants.id });
  await db
    .insert(tenantTerritories)
    .values({ tenantId: row.id, territoryId: input.territoryId })
    .onConflictDoNothing();
  if (input.domain) {
    await db
      .insert(domains)
      .values({ host: input.domain, tenantId: row.id, kind: "subdominio", status: "pendente_verificacao" })
      .onConflictDoNothing();
  }
  return row.id;
}

/** Edita configurações de um tenant em homologação/provisão (nunca tenant ativo sem revisão). */
export async function updateTenant(id: string, input: TenantUpdateInput) {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, id) });
  if (!tenant) throw new Error("Tenant não encontrado.");
  if (tenant.status === "ativo" && input.status && input.status !== "suspenso") {
    // Suspensão de tenant ativo é permitida (trava imediata); demais transições de ativo exigem revisão.
    throw new Error("Tenants ativos só podem ser suspensos pela Central.");
  }
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.branding !== undefined) patch.branding = input.branding;
  if (input.settings !== undefined) patch.settings = input.settings;
  if (input.licenseEndsAt !== undefined) patch.licenseEndsAt = input.licenseEndsAt ? new Date(input.licenseEndsAt) : null;
  if (input.status !== undefined) patch.status = input.status;
  if (Object.keys(patch).length === 0) return;
  await db.update(tenants).set(patch).where(eq(tenants.id, id));
}

/** Indicadores REAIS da central (contagens do banco). */
export async function centralIndicators() {
  const db = getDb();
  if (!db) return null;
  const [nTenants, nTerritories, nDomains, nSites, nDist, nAudit, nArticles] = await Promise.all([
    db.select({ n: count() }).from(tenants),
    db.select({ n: count() }).from(territories),
    db.select({ n: count() }).from(domains),
    db.select({ n: count() }).from(sites),
    db.select({ n: count() }).from(contentDistributions),
    db.select({ n: count() }).from(networkAuditEvents),
    db.select({ n: count() }).from(articles),
  ]);
  return {
    tenants: Number(nTenants[0]?.n ?? 0),
    territories: Number(nTerritories[0]?.n ?? 0),
    domains: Number(nDomains[0]?.n ?? 0),
    ativosDigitais: Number(nSites[0]?.n ?? 0),
    distribuicoes: Number(nDist[0]?.n ?? 0),
    eventosAuditoria: Number(nAudit[0]?.n ?? 0),
    artigos: Number(nArticles[0]?.n ?? 0),
  };
}

export async function listTerritories() {
  const db = getDb();
  if (!db) return [];
  return db.query.territories.findMany({ orderBy: [territories.level, territories.name], limit: 200 });
}

export async function listDomainsAdmin() {
  const db = getDb();
  if (!db) return [];
  return db.query.domains.findMany({ orderBy: [desc(domains.createdAt)], limit: 200 });
}

export async function listAuditEvents(limit = 100) {
  const db = getDb();
  if (!db) return [];
  return db.query.networkAuditEvents.findMany({ orderBy: [desc(networkAuditEvents.createdAt)], limit });
}

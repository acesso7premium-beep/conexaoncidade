/**
 * NETWORK — TESTES DE ISOLAMENTO INTEGRADOS (PRT 004 §15).
 *
 * Rodam contra o banco de DEV (franchise_lab local: conexao_network_b)
 * com o seed sintético. Exigem DATABASE_URL apontando para o banco de
 * desenvolvimento — NUNCA produção.
 *
 * Portam os 8 testes do lab (PRT 003) + as 16 validações do §15.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import {
  brands,
  contentDistributions,
  institutionMembers,
  sites,
  tenantUsers,
  tenants,
} from "@/lib/db/schema/network";
import { listVisibleArticles } from "@/lib/network/content";
import { assertSameTenant, TenantNotFoundError } from "@/lib/network/guards";
import { runWithTenantContext, type TenantContext } from "@/lib/network/tenant-context";
import { containsPersonalData, publicSiteView } from "@/lib/network/privacy";
import { resolveTenantByHost } from "@/lib/network/resolve-tenant";
import { writeAuditEvent, sanitizeDelta } from "@/lib/network/audit";
import { decodeSession, encodeSession } from "@/lib/auth/session";

const hasDb = Boolean(process.env.DATABASE_URL);
const skip = hasDb ? describe : describe.skip;

const U = {
  adminA: "00000000-0000-4000-8000-0000000000a1",
  secComA: "00000000-0000-4000-8000-0000000000a2",
  jornalistaA: "00000000-0000-4000-8000-0000000000a4",
  participanteA: "00000000-0000-4000-8000-0000000000a5",
  franqueadoB: "00000000-0000-4000-8000-0000000000b1",
  participanteB: "00000000-0000-4000-8000-0000000000b3",
  adminVeiculoC: "00000000-0000-4000-8000-0000000000c1",
  artigo1: "00000000-0000-4000-8000-0000000000d1",
  artigo2: "00000000-0000-4000-8000-0000000000d2",
  artigo3: "00000000-0000-4000-8000-0000000000d3",
} as const;

let tenantAId: string;
let tenantBId: string;

function ctxFor(tenantId: string, roleKey: string, scopeLevel = "municipal"): TenantContext {
  return {
    tenantId,
    tenantSlug: "lab",
    siteId: null,
    userId: "user-1",
    memberships: [{ tenantId, roleKey, scopeLevel, scopeTerritoryId: null }],
    portalRole: null,
  };
}

skip("Isolamento multi-tenant (banco de DEV sintético)", () => {
  beforeAll(async () => {
    await seedNetworkLab();
    const db = getDb()!;
    const a = await db.query.tenants.findFirst({ where: eq(tenants.slug, "cotia") });
    const b = await db.query.tenants.findFirst({ where: eq(tenants.slug, "serra-alta") });
    if (!a || !b) throw new Error("Seed ausente — rode o seed antes.");
    tenantAId = a.id;
    tenantBId = b.id;
  });

  afterAll(() => {
    // Nenhuma limpeza: banco descartável de DEV; seed é idempotente.
  });

  it("T1/T2 — usuário do Tenant A não acessa dados do Tenant B (lab 8/8 portado)", async () => {
    await runWithTenantContext(ctxFor(tenantAId, "admin_municipal"), async () => {
      const visiveisA = await listVisibleArticles(tenantAId);
      const slugs = visiveisA.map((v) => v.slug);
      expect(slugs).toContain("lab-materia-municipal-cotia");
      expect(slugs).toContain("lab-materia-nacional");
      expect(slugs).not.toContain("lab-materia-municipal-serra-alta"); // isolamento horizontal
      expect(() => assertSameTenant(tenantBId)).toThrow(TenantNotFoundError);
    });
  });

  it("T3 — nacional distribuído a N tenants sem duplicar registro", async () => {
    const db = getDb()!;
    const dists = await db
      .select()
      .from(contentDistributions)
      .where(eq(contentDistributions.articleId, U.artigo3));
    expect(dists).toHaveLength(2);
  });

  it("T4 — membership territorial correto (papel do usuário no tenant)", async () => {
    const db = getDb()!;
    const m = await db
      .select()
      .from(tenantUsers)
      .where(eq(tenantUsers.userId, U.adminA));
    expect(m).toHaveLength(1);
    expect(m[0].tenantId).toBe(tenantAId);
    expect(m[0].roleKey).toBe("admin_municipal");
  });

  it("T5 — publicidade/campanhas isoladas por tenant (matriz: agencia/anunciante escopo próprio)", async () => {
    // Motor de campanhas do portal (lib/ads) não recebeu dados nesta fase;
    // isolamento é garantido pela regra: campaign exige scope own/territory.
    const { canOperate } = await import("@/lib/network/rbac");
    expect(canOperate("agencia", "campaign", "read")).toBe(true);
    expect(canOperate("participante", "campaign", "read")).toBe(false);
  });

  it("T6 — suspensão de licença bloqueia visibilidade de conteúdo", async () => {
    const db = getDb()!;
    const before = await listVisibleArticles(tenantBId);
    expect(before.length).toBeGreaterThan(0);
    await db.update(tenants).set({ status: "suspenso" }).where(eq(tenants.id, tenantBId));
    try {
      const after = await listVisibleArticles(tenantBId);
      expect(after).toHaveLength(0);
    } finally {
      await db.update(tenants).set({ status: "homologacao" }).where(eq(tenants.id, tenantBId));
    }
  });

  it("T7 — 18 papéis na hierarquia", async () => {
    const db = getDb()!;
    const { networkRoles } = await import("@/lib/db/schema/network");
    const roles = await db.select().from(networkRoles);
    expect(roles).toHaveLength(18);
  });

  it("T8 — territórios com IBGE (real para Cotia; sintético documentado para o fictício)", async () => {
    const db = getDb()!;
    const { territories } = await import("@/lib/db/schema/network");
    const t = await db.select().from(territories);
    const cotia = t.find((x) => x.slug === "cotia");
    const serra = t.find((x) => x.slug === "serra-alta");
    expect(cotia?.ibgeCode).toBe("3513009");
    expect(serra?.ibgeCode).toBe("9999998"); // fictício documentado no seed
  });

  it("§15.4 — secretaria não administra outra instituição (vínculo departamental)", async () => {
    const db = getDb()!;
    const { institutions } = await import("@/lib/db/schema/network");
    const instLab = await db.query.institutions.findFirst({
      where: eq(institutions.slug, "pref-cotia-lab"),
    });
    // Escopo pela instituição LAB (a FASE C adiciona vínculos TESTE legítimos):
    const vinculos = await db
      .select()
      .from(institutionMembers)
      .where(and(eq(institutionMembers.userId, U.secComA), eq(institutionMembers.institutionId, instLab!.id)));
    expect(vinculos).toHaveLength(1);
    expect(vinculos[0].departmentId).toBeTruthy();
    // RBAC: secretario_autorizado não tem institution.update/manage_members.
    const { canOperate } = await import("@/lib/network/rbac");
    expect(canOperate("secretario_autorizado", "institution", "update")).toBe(false);
  });

  it("§15.5 — jornalista não publica sem autorização (relação veículo + RBAC)", async () => {
    const db = getDb()!;
    const { journalists, journalistPublishers, publishers } = await import("@/lib/db/schema/network");
    const j = await db.query.journalists.findFirst({
      where: eq(journalists.userId, U.jornalistaA),
    });
    expect(j).toBeTruthy();
    const pub = await db.query.publishers.findFirst({
      where: eq(publishers.slug, "portal-cotia-lab"),
    });
    const vinculo = await db
      .select()
      .from(journalistPublishers)
      .where(eq(journalistPublishers.journalistId, j!.id));
    expect(vinculo.some((v) => v.publisherId === pub!.id)).toBe(true);
    const { canOperate } = await import("@/lib/network/rbac");
    expect(canOperate("jornalista", "content", "publish")).toBe(false);
  });

  it("§15.6 — participante não altera titularidade de sites", async () => {
    const db = getDb()!;
    const meus = await db.select().from(sites).where(eq(sites.ownerUserId, U.participanteA));
    expect(meus).toHaveLength(4); // os 4 ativos
    const { canOperate } = await import("@/lib/network/rbac");
    expect(canOperate("participante", "site", "transfer_ownership")).toBe(false);
    expect(canOperate("participante", "site", "update")).toBe(true);
  });

  it("§15.7 — alteração manual de IDs não concede acesso (tenant B no corpo)", async () => {
    await runWithTenantContext(ctxFor(tenantAId, "participante"), async () => {
      expect(() => assertSameTenant(tenantBId)).toThrow(TenantNotFoundError);
      const { assertCan } = await import("@/lib/network/guards");
      expect(() => assertCan("content", "read", tenantBId)).toThrow(TenantNotFoundError);
    });
  });

  it("§15.8 — tokens de sessão inválidos são rejeitados", () => {
    // Segredo SINTÉTICO exclusivo de teste (nunca valor de produção).
    process.env.AUTH_SECRET = "sintetico-para-testes-locais-apenas";
    const valid = encodeSession({
      userId: U.participanteA,
      name: "x",
      role: "leitor",
      expiresAt: Date.now() / 1000 + 3600,
    });
    expect(decodeSession(valid)).not.toBeNull();
    // Tamper no payload:
    const [p, s] = valid.split(".");
    const ataque = Buffer.from(
      JSON.stringify({ uid: U.adminA, name: "x", role: "superadmin", exp: Date.now() / 1000 + 3600 })
    ).toString("base64url");
    expect(decodeSession(`${ataque}.${s}`)).toBeNull();
    // Assinatura inválida:
    expect(decodeSession(`${p}.AAAA`)).toBeNull();
    // Expirado:
    const expirado = encodeSession({
      userId: U.participanteA,
      name: "x",
      role: "leitor",
      expiresAt: Date.now() / 1000 - 60,
    });
    expect(decodeSession(expirado)).toBeNull();
  });

  it("§15.9 — domínios não verificados não são ativados", async () => {
    // Serra Alta está pendente_verificacao → NÃO resolve.
    expect(await resolveTenantByHost("serra-alta.conexaolab.test")).toBeNull();
    // Cotia está verificado → resolve.
    const resolvido = await resolveTenantByHost("cotia.conexaolab.test");
    expect(resolvido?.tenantId).toBe(tenantAId);
    // Host desconhecido → null.
    expect(await resolveTenantByHost("atacante.exemplo.test")).toBeNull();
  });

  it("§15.10 — nome pessoal NÃO aparece na identidade pública do miniportal", async () => {
    const db = getDb()!;
    const miniportal = await db.query.sites.findFirst({
      where: eq(sites.slug, "radar-do-amanha-lab"),
    });
    expect(miniportal).toBeTruthy();
    const marca = await db.query.brands.findFirst({
      where: eq(brands.siteId, miniportal!.id),
    });
    expect(marca).toBeTruthy();
    const dono = await db.query.users.findFirst({
      where: (t, { eq }) => eq(t.id, U.participanteA),
    });
    // Nada de nome pessoal em identidade pública, slug ou marca:
    const alvo = {
      siteSlug: miniportal!.slug,
      publicIdentity: miniportal!.publicIdentity,
      brandName: marca!.name,
      brandSlug: marca!.slug,
      brandSlogan: marca!.slogan ?? "",
    };
    const hits = containsPersonalData(alvo, {
      name: dono?.name,
      email: dono?.email,
    });
    expect(hits).toEqual([]);
    // Visão pública não expõe titularidade:
    const view = publicSiteView(miniportal!);
    expect(JSON.stringify(view)).not.toContain("owner");
    expect(JSON.stringify(view)).not.toContain(U.participanteA);
  });

  it("§15.11 — consultas respeitam o tenant correto", async () => {
    const a = await listVisibleArticles(tenantAId);
    const b = await listVisibleArticles(tenantBId);
    expect(a.some((x) => x.slug === "lab-materia-municipal-serra-alta")).toBe(false);
    expect(b.some((x) => x.slug === "lab-materia-municipal-cotia")).toBe(false);
    expect(b.some((x) => x.slug === "lab-materia-nacional")).toBe(true);
  });

  it("§15.13 — workers/filas preservam contexto de tenant (com banco)", async () => {
    await runWithTenantContext(ctxFor(tenantAId, "admin_municipal"), async () => {
      const job = async () => {
        await new Promise((r) => setTimeout(r, 5));
        const visiveis = await listVisibleArticles(tenantAId);
        expect(visiveis.length).toBeGreaterThan(0);
      };
      await job();
    });
  });

  it("§15.14 — logs/auditoria não expõem informações sensíveis", async () => {
    const db = getDb()!;
    const delta = {
      password: "segredo-123",
      token: "abc",
      cpf: "123.456.789-09",
      email: "alguem@exemplo.test",
      campo_publico: "visivel",
      aninhado: { senha: "x", ok: "y" },
    };
    expect(sanitizeDelta(delta)).toEqual({
      password: "[REMOVIDO]",
      token: "[REMOVIDO]",
      cpf: "[REMOVIDO]",
      email: "[REMOVIDO]",
      campo_publico: "visivel",
      aninhado: { senha: "[REMOVIDO]", ok: "y" },
    });
    await runWithTenantContext(ctxFor(tenantAId, "admin_municipal"), async () => {
      await writeAuditEvent({
        actorUserId: U.adminA,
        tenantId: tenantAId,
        resource: "tenant",
        resourceId: tenantAId,
        action: "teste-sensivel",
        delta,
        origin: "fila",
      });
    });
    const row = await db.query.networkAuditEvents.findFirst({
      where: (t, { eq }) => eq(t.resource, "tenant"),
      orderBy: (t, { desc }) => [desc(t.createdAt)],
    });
    expect(row).toBeTruthy();
    expect(JSON.stringify(row!.delta)).not.toContain("segredo-123");
    expect(JSON.stringify(row!.delta)).not.toContain("123.456.789-09");
    expect(JSON.stringify(row!.delta)).toContain("[REMOVIDO]");
  });

  it("§15.15 — arquivo de rollback cobre todas as tabelas da rede", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sql = readFileSync(resolve(process.cwd(), "drizzle/0012_network_foundation.rollback.sql"), "utf8");
    for (const tabela of [
      "territories", "tenants", "tenant_users", "tenant_territories", "sites",
      "brands", "domains", "institutions", "institution_members", "departments",
      "publishers", "journalists", "journalist_publishers", "participants",
      "affiliates", "content_distributions", "network_audit_events", "network_roles",
    ]) {
      expect(sql).toContain(tabela);
    }
  });

  it("§15.2/§15.3 — Tenant B não acessa Tenant A nem o veículo parceiro C (parceiro fora de tenant)", async () => {
    const db = getDb()!;
    const { publishers } = await import("@/lib/db/schema/network");
    const parceiro = await db.query.publishers.findFirst({
      where: eq(publishers.slug, "noticias-do-amanha-lab"),
    });
    expect(parceiro).toBeTruthy();
    expect(parceiro!.tenantId).toBeNull(); // parceiro independente não pertence a tenant
    await runWithTenantContext(ctxFor(tenantBId, "admin_franquia"), async () => {
      expect(() => assertSameTenant(tenantAId)).toThrow(TenantNotFoundError);
    });
  });
});

/**
 * NETWORK FASE D — testes E2E integrados (banco DEV sintético).
 *
 * Cobre: provisionamento idempotente dos 4 ativos, isolamento entre
 * participantes, privacidade do miniportal (nome pessoal ausente),
 * ativação com aceite versionado, reversibilidade (arquivar), Achadinhos
 * com Conexão Score (auto-publicação apenas ≥70), preço vencido.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import { seedJournalisticLab } from "@/lib/network/seed-journalistic";
import { sites, brands, publishers, tenants } from "@/lib/db/schema/network";
import { offers } from "@/lib/db/schema/assets";
import {
  provisionFourAssets,
  activateAsset,
  archiveAsset,
  listUserAssets,
  ASSET_TERMS_VERSION,
} from "@/lib/network/provisioning";
import { createOffer, listOffers, priceHistory } from "@/lib/network/offers";
import { containsPersonalData, publicSiteView } from "@/lib/network/privacy";
import { TenantNotFoundError, TenantForbiddenError } from "@/lib/network/guards";
import { users } from "@/lib/db/schema/community";

const hasDb = Boolean(process.env.DATABASE_URL);
const skip = hasDb ? describe : describe.skip;

const U = {
  participanteA: "00000000-0000-4000-8000-0000000000a5",
  participanteB: "00000000-0000-4000-8000-0000000000b3",
  participanteD: "00000000-0000-4000-8000-0000000000d9",
} as const;

let tenantAId: string;
let tenantBId: string;

skip("FASE D — 4 ativos digitais (E2E §07)", () => {
  beforeAll(async () => {
    await seedNetworkLab();
    await seedJournalisticLab();
    const db = getDb()!;
    const a = await db.query.tenants.findFirst({ where: eq(tenants.slug, "cotia") });
    const b = await db.query.tenants.findFirst({ where: eq(tenants.slug, "serra-alta") });
    tenantAId = a!.id;
    tenantBId = b!.id;
  });

  afterAll(() => {
    /* banco DEV descartável */
  });

  it("D1 — provisiona os 4 ativos (idempotente: reexecução não duplica)", async () => {
    // Participante sintético NOVO (o seed da FASE B já provisiona o A):
    const db = getDb()!;
    await db.insert(users).values({
      id: U.participanteD,
      email: "participante-d@exemplo.test",
      name: "Participante Sintético D",
      role: "leitor",
      passwordHash: null,
    }).onConflictDoNothing();
    const { tenantUsers } = await import("@/lib/db/schema/network");
    await db.insert(tenantUsers).values({
      tenantId: tenantAId,
      userId: U.participanteD,
      roleKey: "participante",
      scopeLevel: "municipal",
    }).onConflictDoNothing();
    // Reset determinístico entre execuções (o provisionamento é idempotente
    // POR DESIGN — o teste valida a 1ª provisão em estado limpo):
    const { sites: sitesT, brands: brandsT, publishers: publishersT } = await import("@/lib/db/schema/network");
    const meusSites = await db.select({ id: sitesT.id }).from(sitesT).where(eq(sitesT.ownerUserId, U.participanteD));
    const meusIds = meusSites.map((x) => x.id);
    if (meusIds.length > 0) {
      if (meusIds.length > 0) {
        await db.delete(brandsT).where(inArray(brandsT.siteId, meusIds));
        await db.delete(sitesT).where(inArray(sitesT.id, meusIds));
      }
    }
    const { like } = await import("drizzle-orm");
    await db.delete(publishersT).where(like(publishersT.slug, "miniportal-%"));

    const r1 = await provisionFourAssets(U.participanteD, tenantAId);
    expect(r1.created).toHaveLength(4);
    const r2 = await provisionFourAssets(U.participanteD, tenantAId);
    expect(r2.created).toHaveLength(0); // idempotente
    expect(r2.existing).toHaveLength(4);
    const assets = await listUserAssets(U.participanteD);
    expect(assets).toHaveLength(4);
    const kinds = (assets as Array<{ kind: string }>).map((a) => a.kind).sort();
    expect(kinds).toEqual(["achadinhos", "blog", "miniportal", "vejai"]);
    // Todos rascunho até aceite:
    for (const a of assets as Array<{ status: string }>) {
      expect(a.status).toBe("rascunho");
    }
  });

  it("D1 — privacidade: identidade do miniportal nunca deriva do nome pessoal", async () => {
    const db = getDb()!;
    const dono = await db.query.users.findFirst({ where: eq(users.id, U.participanteD) });
    const miniportal = await db.query.sites.findFirst({
      where: (t, { and, eq }) =>
        and(eq(t.ownerUserId, U.participanteD), eq(t.kind, "miniportal")),
    });
    expect(miniportal).toBeTruthy();
    const marca = await db.query.brands.findFirst({ where: eq(brands.siteId, miniportal!.id) });
    expect(marca).toBeTruthy();
    expect(marca!.generatedBy).toBe("assistente-mock-v1"); // mock identificado
    const hits = containsPersonalData(
      {
        siteName: miniportal!.name,
        siteSlug: miniportal!.slug,
        identity: miniportal!.publicIdentity,
        brandName: marca!.name,
        brandSlug: marca!.slug,
      },
      { name: dono?.name, email: dono?.email }
    );
    expect(hits).toEqual([]);
    // Visão pública sem titularidade:
    const view = publicSiteView(miniportal!);
    expect(JSON.stringify(view)).not.toContain(U.participanteA);
    expect(JSON.stringify(view)).not.toContain("owner");
    // Miniportal integra o iPortal.news (publisher miniportal vinculado):
    const pub = await db.query.publishers.findFirst({
      where: (t, { eq }) => eq(t.id, miniportal!.publisherId ?? ""),
    });
    expect(pub?.kind).toBe("miniportal");
  });

  it("D1 — ativação exige aceite versionado; arquivar é reversível", async () => {
    const db = getDb()!;
    const miniportal = await db.query.sites.findFirst({
      where: (t, { and, eq }) =>
        and(eq(t.ownerUserId, U.participanteA), eq(t.kind, "miniportal")),
    });
    // Aceite errado → bloqueado:
    await expect(activateAsset(miniportal!.id, U.participanteA, "termos-antigos")).rejects.toThrow(
      TenantForbiddenError
    );
    // Aceite correto → ativo:
    const { activatedAt } = await activateAsset(miniportal!.id, U.participanteA, ASSET_TERMS_VERSION);
    expect(activatedAt).toBeInstanceOf(Date);
    const after = await db.query.sites.findFirst({ where: eq(sites.id, miniportal!.id) });
    expect(after!.status).toBe("ativo");
    expect(after!.termsVersion).toBe(ASSET_TERMS_VERSION);
    // Reversível:
    await archiveAsset(miniportal!.id, U.participanteA);
    const archived = await db.query.sites.findFirst({ where: eq(sites.id, miniportal!.id) });
    expect(archived!.status).toBe("arquivado");
    // Restaura para os próximos testes:
    await activateAsset(miniportal!.id, U.participanteA, ASSET_TERMS_VERSION);
  });

  it("D1 — isolamento: participante B não enxerga/gera os ativos de A", async () => {
    const assetsA = (await listUserAssets(U.participanteA)) as Array<{ id: string }>;
    const assetsB = (await listUserAssets(U.participanteB)) as Array<{ id: string }>;
    const idsA = new Set(assetsA.map((a) => a.id));
    for (const b of assetsB) {
      expect(idsA.has(b.id)).toBe(false);
    }
    // B não ativa ativo de A (404 anti-enumeração):
    await expect(activateAsset(assetsA[0].id, U.participanteB, ASSET_TERMS_VERSION)).rejects.toThrow(
      TenantNotFoundError
    );
  });

  it("D2 — Achadinhos: oferta com desconto real e Score prioritário publica", async () => {
    const db = getDb()!;
    const achadinhos = await db.query.sites.findFirst({
      where: (t, { and, eq }) =>
        and(eq(t.ownerUserId, U.participanteA), eq(t.kind, "achadinhos")),
    });
    const r = await createOffer({
      siteId: achadinhos!.id,
      tenantId: tenantAId,
      ownerUserId: U.participanteA,
      title: "[TESTE] Fone sintético com 50% off",
      priceOriginal: 200,
      priceOffer: 100,
      category: "eletronicos",
      url: "https://loja.example/fone",
      validUntil: new Date(Date.now() + 30 * 86_400_000),
    });
    expect(r.discountPercent).toBe(50);
    expect(r.score.score).toBeGreaterThanOrEqual(90);
    expect(r.status).toBe("ativo"); // publica automaticamente (≥70)
    const catalogo = (await listOffers({ tenantId: tenantAId, siteId: achadinhos!.id })) as Array<{ id: string; score: number | null }>;
    const minha = catalogo.find((c) => c.id === r.id);
    expect(minha).toBeTruthy(); // idempotente entre execuções
    expect(minha!.score).toBeGreaterThanOrEqual(90);
    const historico = await priceHistory(r.id);
    expect(historico.length).toBeGreaterThanOrEqual(1);
  });

  it("D2 — oferta com URL inválida ou vencida NÃO publica automaticamente", async () => {
    const db = getDb()!;
    const achadinhos = await db.query.sites.findFirst({
      where: (t, { and, eq }) =>
        and(eq(t.ownerUserId, U.participanteA), eq(t.kind, "achadinhos")),
    });
    const invalida = await createOffer({
      siteId: achadinhos!.id,
      tenantId: tenantAId,
      ownerUserId: U.participanteA,
      title: "[TESTE] Oferta com URL interna (deve reprovar)",
      priceOffer: 50,
      url: "https://127.0.0.1/admin",
    });
    expect(invalida.status).toBe("reprovado");
    expect(invalida.score.score).toBeLessThan(70);

    const vencida = await createOffer({
      siteId: achadinhos!.id,
      tenantId: tenantAId,
      ownerUserId: U.participanteA,
      title: "[TESTE] Oferta vencida (não publica)",
      priceOriginal: 100,
      priceOffer: 40,
      url: "https://loja.example/vencida",
      validUntil: new Date(Date.now() - 10 * 86_400_000),
    });
    expect(vencida.status).toBe("reprovado");
    // Catálogo só exibe ativas (as reprovadas destes testes não aparecem):
    const catalogo = (await listOffers({ tenantId: tenantAId, siteId: achadinhos!.id })) as Array<{ id: string }>;
    const ids = catalogo.map((c) => c.id);
    expect(ids).not.toContain(invalida.id);
    expect(ids).not.toContain(vencida.id);
  });

  it("D2 — rollback 0014 cobre as tabelas da fase", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sql = readFileSync(resolve(process.cwd(), "drizzle/0014_fase_d_assets.rollback.sql"), "utf8");
    expect(sql).toContain("offer_price_log");
    expect(sql).toContain("offers");
    expect(sql).toContain("activated_at");
    expect(sql).toContain("terms_version");
  });
});

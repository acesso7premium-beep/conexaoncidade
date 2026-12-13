/**
 * NETWORK — Seed de homologação sintética (PRT 004 · §14).
 *
 * AMBIENTE EXCLUSIVAMENTE SINTÉTICO — dados claramente identificados
 * como teste ("LAB", @exemplo.test, domínios .test/.example, IBGE
 * fictício 9999998). NUNCA executar contra produção.
 *
 * Tenant A — unidade piloto Cotia (cidade real, dados fictícios):
 *   portal regional, Secretaria de Comunicação (fictícia), Secretaria
 *   de Saúde (fictícia), jornalista sintético, participante sintético.
 * Tenant B — segunda unidade territorial FICTÍCIA (Serra Alta, IBGE
 *   sintético): portal independente, secretaria fictícia, jornalista
 *   sintético, participante sintético.
 * Tenant C — veículo jornalístico parceiro independente: domínio
 *   externo simulado (.example), equipe editorial própria.
 *
 * Idempotente: UUIDs fixos + onConflictDoNothing.
 */

import { getDb } from "@/lib/db";
import {
  affiliates,
  brands,
  contentDistributions,
  departments,
  domains,
  institutionMembers,
  institutions,
  journalistPublishers,
  journalists,
  networkAuditEvents,
  networkRoles,
  participants,
  publishers,
  sites,
  tenantTerritories,
  tenants,
  tenantUsers,
  territories,
} from "@/lib/db/schema/network";
import { NETWORK_ROLES } from "@/lib/network/roles";
import { articles } from "@/lib/db/schema/editorial";
import { users } from "@/lib/db/schema/community";
import { cities, categories } from "@/lib/db/schema/taxonomy";

/* UUIDs fixos de laboratório (não são usuários reais). */
const U = {
  adminA: "00000000-0000-4000-8000-0000000000a1",
  secComA: "00000000-0000-4000-8000-0000000000a2",
  secSaudeA: "00000000-0000-4000-8000-0000000000a3",
  jornalistaA: "00000000-0000-4000-8000-0000000000a4",
  participanteA: "00000000-0000-4000-8000-0000000000a5",
  franqueadoB: "00000000-0000-4000-8000-0000000000b1",
  jornalistaB: "00000000-0000-4000-8000-0000000000b2",
  participanteB: "00000000-0000-4000-8000-0000000000b3",
  adminVeiculoC: "00000000-0000-4000-8000-0000000000c1",
  editorC: "00000000-0000-4000-8000-0000000000c2",
  jornalistaC: "00000000-0000-4000-8000-0000000000c3",
  artigo1: "00000000-0000-4000-8000-0000000000d1",
  artigo2: "00000000-0000-4000-8000-0000000000d2",
  artigo3: "00000000-0000-4000-8000-0000000000d3",
} as const;

const DOMINIO_TESTE = "conexaolab.test";

export async function seedNetworkLab(): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL ausente — defina o banco de DEV antes do seed.");

  /* ── Papéis (18) ── */
  await db
    .insert(networkRoles)
    .values(NETWORK_ROLES.map((r) => ({ ...r })))
    .onConflictDoNothing();

  /* ── Territórios ── */
  await db
    .insert(territories)
    .values([
      { ibgeCode: "35", level: "estado", name: "São Paulo", slug: "sp" },
      { ibgeCode: "3513009", level: "municipio", name: "Cotia", slug: "cotia" },
      // Município FICTÍCIO — IBGE sintético 9999998 (documentado, nunca real).
      { ibgeCode: "9999998", level: "municipio", name: "Serra Alta (LAB)", slug: "serra-alta" },
    ])
    .onConflictDoNothing();

  const [terCotia, terSerra] = await Promise.all([
    db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "cotia") }),
    db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "serra-alta") }),
  ]);
  if (!terCotia || !terSerra) throw new Error("Territórios do seed ausentes.");

  /* ── Tenants A e B ── */
  await db
    .insert(tenants)
    .values([
      {
        name: "Portal Cotia (LAB)",
        slug: "cotia",
        status: "ativo",
        territoryId: terCotia.id,
        domain: `cotia.${DOMINIO_TESTE}`,
        branding: { cor_primaria: "#FFC20A" },
        settings: { pilot: true },
        licenseEndsAt: new Date("2027-12-31T00:00:00Z"),
      },
      {
        name: "Portal Serra Alta (LAB)",
        slug: "serra-alta",
        status: "homologacao",
        territoryId: terSerra.id,
        domain: null,
        branding: { cor_primaria: "#FFC20A" },
        settings: {},
        licenseEndsAt: new Date("2027-12-31T00:00:00Z"),
      },
    ])
    .onConflictDoNothing();

  const [tenantA, tenantB] = await Promise.all([
    db.query.tenants.findFirst({ where: (t, { eq }) => eq(t.slug, "cotia") }),
    db.query.tenants.findFirst({ where: (t, { eq }) => eq(t.slug, "serra-alta") }),
  ]);
  if (!tenantA || !tenantB) throw new Error("Tenants do seed ausentes.");

  await db
    .insert(tenantTerritories)
    .values([
      { tenantId: tenantA.id, territoryId: terCotia.id, exclusivo: true },
      { tenantId: tenantB.id, territoryId: terSerra.id, exclusivo: true },
    ])
    .onConflictDoNothing();

  /* ── Usuários sintéticos (e-mails @exemplo.test — TLD reservado) ── */
  const userRows = [
    { id: U.adminA, email: "admin-a@exemplo.test", name: "Admin Sintético Lab A" },
    { id: U.secComA, email: "sec-com-a@exemplo.test", name: "Secretário Sintético de Comunicação" },
    { id: U.secSaudeA, email: "sec-saude-a@exemplo.test", name: "Secretária Sintética de Saúde" },
    { id: U.jornalistaA, email: "jo-reporter-a@exemplo.test", name: "Jô Repórter Sintética A" },
    { id: U.participanteA, email: "participante-a@exemplo.test", name: "Zuleica Borba (Sintética)" },
    { id: U.franqueadoB, email: "franqueado-b@exemplo.test", name: "Franqueado Sintético B" },
    { id: U.jornalistaB, email: "reporter-b@exemplo.test", name: "Repórter Sintético B" },
    { id: U.participanteB, email: "participante-b@exemplo.test", name: "Participante Sintético B" },
    { id: U.adminVeiculoC, email: "editora-c@exemplo.test", name: "Editora Sintética C" },
    { id: U.editorC, email: "editor-c@exemplo.test", name: "Editor Sintético C" },
    { id: U.jornalistaC, email: "reporter-c@exemplo.test", name: "Repórter Sintético C" },
  ];
  for (const u of userRows) {
    await db
      .insert(users)
      .values({ id: u.id, email: u.email, name: u.name, role: "leitor", passwordHash: null })
      .onConflictDoNothing();
  }

  /* ── Memberships por tenant ── */
  await db
    .insert(tenantUsers)
    .values([
      { tenantId: tenantA.id, userId: U.adminA, roleKey: "admin_municipal", scopeLevel: "municipal", scopeTerritoryId: terCotia.id },
      { tenantId: tenantA.id, userId: U.secComA, roleKey: "secretario_autorizado", scopeLevel: "municipal" },
      { tenantId: tenantA.id, userId: U.secSaudeA, roleKey: "secretario_autorizado", scopeLevel: "municipal" },
      { tenantId: tenantA.id, userId: U.jornalistaA, roleKey: "jornalista", scopeLevel: "municipal" },
      { tenantId: tenantA.id, userId: U.participanteA, roleKey: "participante", scopeLevel: "municipal" },
      { tenantId: tenantB.id, userId: U.franqueadoB, roleKey: "admin_franquia", scopeLevel: "municipal", scopeTerritoryId: terSerra.id },
      { tenantId: tenantB.id, userId: U.jornalistaB, roleKey: "jornalista", scopeLevel: "municipal" },
      { tenantId: tenantB.id, userId: U.participanteB, roleKey: "participante", scopeLevel: "municipal" },
    ])
    .onConflictDoNothing();

  /* ── Instituição e secretarias FICTÍCIAS do Tenant A ── */
  const inst = (
    await db
      .insert(institutions)
      .values({
        name: "Prefeitura de Cotia (LAB)",
        slug: "pref-cotia-lab",
        tenantId: tenantA.id,
        territoryId: terCotia.id,
        status: "verificado",
        verifiedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning()
  )[0];
  const instRow =
    inst ??
    (await db.query.institutions.findFirst({
      where: (t, { eq }) => eq(t.slug, "pref-cotia-lab"),
    }));
  if (!instRow) throw new Error("Instituição do seed ausente.");

  const deps = await db
    .insert(departments)
    .values([
      { institutionId: instRow.id, name: "Secretaria de Comunicação (LAB)", slug: "sec-com-lab" },
      { institutionId: instRow.id, name: "Secretaria de Saúde (LAB)", slug: "sec-saude-lab" },
    ])
    .onConflictDoNothing()
    .returning();

  const depCom =
    deps.find((d) => d.slug === "sec-com-lab") ??
    (await db.query.departments.findFirst({
      where: (t, { eq }) => eq(t.slug, "sec-com-lab"),
    }));
  const depSaude =
    deps.find((d) => d.slug === "sec-saude-lab") ??
    (await db.query.departments.findFirst({
      where: (t, { eq }) => eq(t.slug, "sec-saude-lab"),
    }));
  if (!depCom || !depSaude) throw new Error("Secretarias do seed ausentes.");

  await db
    .insert(institutionMembers)
    .values([
      { institutionId: instRow.id, departmentId: depCom.id, userId: U.secComA, roleKey: "secretario_autorizado" },
      { institutionId: instRow.id, departmentId: depSaude.id, userId: U.secSaudeA, roleKey: "secretario_autorizado" },
    ])
    .onConflictDoNothing();

  /* ── Veículos: próprio (A) e parceiro externo (C) ── */
  await db
    .insert(publishers)
    .values([
      { name: "Portal Cotia (LAB)", slug: "portal-cotia-lab", kind: "proprio", tenantId: tenantA.id },
      {
        name: "Notícias do Amanhã (LAB)",
        slug: "noticias-do-amanha-lab",
        kind: "parceiro",
        tenantId: null,
        externalDomain: "noticias-do-amanha.example",
      },
    ])
    .onConflictDoNothing();

  const [pubA, pubC] = await Promise.all([
    db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "portal-cotia-lab") }),
    db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab") }),
  ]);
  if (!pubA || !pubC) throw new Error("Veículos do seed ausentes.");

  /* ── Jornalistas + vínculos ── */
  await db
    .insert(journalists)
    .values([
      { userId: U.jornalistaA, nomeProfissional: "Jô Repórter Sintética A", status: "verificado" },
      { userId: U.jornalistaB, nomeProfissional: "Repórter Sintético B", status: "verificado" },
      { userId: U.jornalistaC, nomeProfissional: "Repórter Sintético C", status: "verificado" },
    ])
    .onConflictDoNothing();

  const [jA, jC] = await Promise.all([
    db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaA) }),
    db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaC) }),
  ]);
  if (!jA || !jC) throw new Error("Jornalistas do seed ausentes.");

  await db
    .insert(journalistPublishers)
    .values([
      { journalistId: jA.id, publisherId: pubA.id, role: "jornalista" },
      { journalistId: jC.id, publisherId: pubC.id, role: "jornalista" },
    ])
    .onConflictDoNothing();

  /* ── Participantes e afiliado sintéticos ── */
  await db.insert(participants).values([
    { userId: U.participanteA },
    { userId: U.participanteB },
  ]).onConflictDoNothing();
  await db
    .insert(affiliates)
    .values([{ userId: U.participanteA, program: "programa-sintetico", status: "pendente" }])
    .onConflictDoNothing();

  /* ── Os 4 ativos digitais do participante A (Tenant A) ──
   * Identidades 100% editoriais/fictícias — NENHUM dado pessoal. */
  const siteDefs = [
    {
      kind: "miniportal" as const,
      name: "Radar do Amanhã (LAB)",
      slug: "radar-do-amanha-lab",
      publicIdentity: {
        brand: "Radar do Amanhã",
        slogan: "Notícias sintéticas para testes de isolamento",
        palette: { primary: "#0E7490" },
        categories: ["cidades", "educacao"],
        description: "Miniportal fictício de homologação — dados 100% sintéticos.",
      },
    },
    {
      kind: "achadinhos" as const,
      name: "Achadinhos do Amanhã (LAB)",
      slug: "achadinhos-do-amanha-lab",
      publicIdentity: { brand: "Achadinhos do Amanhã", palette: { primary: "#B45309" } },
    },
    {
      kind: "vejai" as const,
      name: "Cartão do Amanhã (LAB)",
      slug: "cartao-do-amanha-lab",
      publicIdentity: { brand: "Cartão do Amanhã", palette: { primary: "#6D28D9" } },
    },
    {
      kind: "blog" as const,
      name: "Ideias do Amanhã (LAB)",
      slug: "ideias-do-amanha-lab",
      publicIdentity: { brand: "Ideias do Amanhã", palette: { primary: "#15803D" } },
    },
  ];

  const insertedSites = await db
    .insert(sites)
    .values(
      siteDefs.map((s) => ({
        tenantId: tenantA.id,
        publisherId: s.kind === "miniportal" ? pubA.id : null,
        ownerUserId: U.participanteA,
        kind: s.kind,
        name: s.name,
        slug: s.slug,
        publicIdentity: s.publicIdentity,
        status: "rascunho" as const,
        featureFlags: {},
      }))
    )
    .onConflictDoNothing()
    .returning();

  const miniportal =
    insertedSites.find((s) => s.kind === "miniportal") ??
    (await db.query.sites.findFirst({
      where: (t, { eq }) => eq(t.slug, "radar-do-amanha-lab"),
    }));
  if (!miniportal) throw new Error("Miniportal do seed ausente.");

  /* ── Marca editorial independente (titularidade privada) ── */
  await db
    .insert(brands)
    .values({
      name: "Radar do Amanhã",
      slug: "marca-radar-amanha-lab",
      slogan: "Notícias sintéticas para testes de isolamento",
      palette: { primary: "#0E7490" },
      categories: ["cidades"],
      ownerUserId: U.participanteA,
      siteId: miniportal.id,
      generatedBy: "assistente-mock-v1",
    })
    .onConflictDoNothing();

  /* ── Domínios (estados + verificação simulada) ── */
  await db
    .insert(domains)
    .values([
      {
        host: `cotia.${DOMINIO_TESTE}`,
        tenantId: tenantA.id,
        kind: "regional",
        status: "verificado",
        verificationToken: "tok-lab-verificado-a",
        verifiedAt: new Date(),
      },
      {
        // NÃO verificado de propósito — teste "domínios não verificados não são ativados".
        host: `serra-alta.${DOMINIO_TESTE}`,
        tenantId: tenantB.id,
        kind: "regional",
        status: "pendente_verificacao",
        verificationToken: "tok-lab-pendente-b",
      },
      {
        host: "noticias-do-amanha.example",
        publisherId: pubC.id,
        kind: "parceiro",
        status: "verificado",
        verificationToken: "tok-lab-parceiro-c",
        verifiedAt: new Date(),
      },
    ])
    .onConflictDoNothing();

  /* ── Artigos sintéticos + distribuições (1 artigo × N tenants) ── */
  await db
    .insert(cities)
    .values([{ name: "Cotia", slug: "cotia", regionId: null, state: "SP" }])
    .onConflictDoNothing();
  const cityCotia = await db.query.cities.findFirst({
    where: (t, { eq }) => eq(t.slug, "cotia"),
  });
  await db
    .insert(categories)
    .values([{ name: "Cidades", slug: "cidades" }])
    .onConflictDoNothing();
  const catCidades = await db.query.categories.findFirst({
    where: (t, { eq }) => eq(t.slug, "cidades"),
  });

  const artigosLab = [
    {
      id: U.artigo1,
      title: "[LAB] Matéria municipal sintética de Cotia",
      slug: "lab-materia-municipal-cotia",
      content: "<p>Conteúdo 100% sintético para homologação.</p>",
      status: "publicada" as const,
      publishedAt: new Date(),
      cityId: cityCotia?.id ?? null,
      categoryId: catCidades?.id ?? null,
    },
    {
      id: U.artigo2,
      title: "[LAB] Matéria municipal sintética de Serra Alta",
      slug: "lab-materia-municipal-serra-alta",
      content: "<p>Conteúdo 100% sintético para homologação.</p>",
      status: "publicada" as const,
      publishedAt: new Date(),
    },
    {
      id: U.artigo3,
      title: "[LAB] Matéria nacional sintética compartilhada",
      slug: "lab-materia-nacional",
      content: "<p>Conteúdo 100% sintético para homologação.</p>",
      status: "publicada" as const,
      publishedAt: new Date(),
    },
  ];
  for (const a of artigosLab) {
    await db.insert(articles).values(a).onConflictDoNothing();
  }

  await db
    .insert(contentDistributions)
    .values([
      { articleId: U.artigo1, tenantId: tenantA.id, scope: "municipal", exclusivo: true, publicadoEm: new Date() },
      { articleId: U.artigo2, tenantId: tenantB.id, scope: "municipal", exclusivo: true, publicadoEm: new Date() },
      { articleId: U.artigo3, tenantId: tenantA.id, scope: "nacional", exclusivo: false, publicadoEm: new Date() },
      { articleId: U.artigo3, tenantId: tenantB.id, scope: "nacional", exclusivo: false, publicadoEm: new Date() },
    ])
    .onConflictDoNothing();

  /* ── Registro de auditoria do próprio seed ── */
  await db
    .insert(networkAuditEvents)
    .values({
      actorUserId: null,
      actorRole: "seed-lab",
      tenantId: null,
      resource: "seed",
      resourceId: "seed-network-lab",
      action: "executado",
      delta: { tenants: ["cotia", "serra-alta"], veiculos: ["noticias-do-amanha-lab"] },
      origin: "worker",
    })
    .onConflictDoNothing();


  console.log(
    `[seed-network-lab] OK — tenants: ${tenantA.slug}/${tenantB.slug} · ` +
      `usuários: 11 · sites: 4 · domínios: 3 · artigos: 3 · tudo SINTÉTICO (LAB).`
  );
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("seed-lab.ts")) {
  seedNetworkLab()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed-network-lab] FALHA:", err);
      process.exit(1);
    });
}

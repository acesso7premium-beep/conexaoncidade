/**
 * NETWORK — Seed jornalístico SINTÉTICO (CONEXAO-NETWORK-FASE-C §39).
 *
 * AMBIENTE EXCLUSIVAMENTE SINTÉTICO — instituições/veículos/jornalistas/
 * releases FICTÍCIOS ("TESTE", @exemplo.test, conteúdo fictício).
 * NUNCA executar contra produção. Idempotente.
 *
 * Cenário: Prefeitura de Cotia — TESTE + 4 secretarias · 4 veículos ·
 * 5 jornalistas (1 participante comunitário SEM credenciamento) ·
 * 6 releases (vacinação, cultura, educação, trânsito, embargado,
 * com correção posterior) · 12 redes temáticas.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  journalistCredentials,
  pressReleases,
  releaseVersions,
} from "@/lib/db/schema/journalistic";
import {
  departments,
  institutionMembers,
  institutions,
  journalistPublishers,
  journalists,
  publishers,
  territories,
  tenants,
  tenantUsers,
} from "@/lib/db/schema/network";
import { users } from "@/lib/db/schema/community";
import { seedThematicNetworks } from "@/lib/network/thematic";

const U = {
  secEduA: "00000000-0000-4000-8000-0000000000e1",
  secCultA: "00000000-0000-4000-8000-0000000000e2",
  jornalistaSaude: "00000000-0000-4000-8000-0000000000f1",
  jornalistaEducacao: "00000000-0000-4000-8000-0000000000f2",
  jornalistaRegional: "00000000-0000-4000-8000-0000000000f3",
  editorParceiro: "00000000-0000-4000-8000-0000000000f4",
} as const;

export async function seedJournalisticLab(): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL ausente — defina o banco de DEV antes do seed.");

  await seedThematicNetworks();

  const tenantA = await db.query.tenants.findFirst({
    where: (t, { eq }) => eq(t.slug, "cotia"),
  });
  const terCotia = await db.query.territories.findFirst({
    where: (t, { eq }) => eq(t.slug, "cotia"),
  });
  if (!tenantA || !terCotia) throw new Error("Rode seedNetworkLab antes.");

  /* ── Instituição TESTE + 4 secretarias ── */
  const inst = (
    await db
      .insert(institutions)
      .values({
        name: "Prefeitura de Cotia (TESTE)",
        slug: "pref-cotia-teste",
        tenantId: tenantA.id,
        territoryId: terCotia.id,
        status: "verificado",
        verifiedAt: new Date(),
        cnpj: "00.000.000/0001-00", // CNPj sintético (documentado)
        tipo: "prefeitura",
        areaAtuacao: "administração municipal (fictícia)",
        contacts: { assessoria: "imprensa@cotia.exemplo.test" },
      })
      .onConflictDoNothing()
      .returning()
  )[0];
  const instRow =
    inst ??
    (await db.query.institutions.findFirst({
      where: (t, { eq }) => eq(t.slug, "pref-cotia-teste"),
    }));
  if (!instRow) throw new Error("Instituição TESTE ausente.");

  const depDefs = [
    { name: "Secretaria de Comunicação (TESTE)", slug: "comunicacao-teste" },
    { name: "Secretaria de Saúde (TESTE)", slug: "saude-teste" },
    { name: "Secretaria de Educação (TESTE)", slug: "educacao-teste" },
    { name: "Secretaria de Cultura (TESTE)", slug: "cultura-teste" },
  ];
  const createdDeps = await db
    .insert(departments)
    .values(depDefs.map((d) => ({ institutionId: instRow.id, ...d })))
    .onConflictDoNothing()
    .returning();
  const getDep = async (slug: string) =>
    createdDeps.find((d) => d.slug === slug) ??
    (await db.query.departments.findFirst({ where: (t, { eq }) => eq(t.slug, slug) }));

  const depCom = (await getDep("comunicacao-teste"))!;
  const depSaude = (await getDep("saude-teste"))!;
  const depEdu = (await getDep("educacao-teste"))!;
  const depCult = (await getDep("cultura-teste"))!;

  /* ── Usuários das secretarias (sintéticos) ── */
  const secUsers = [
    { id: "00000000-0000-4000-8000-0000000000a2", email: "sec-com-a@exemplo.test", name: "Secretário Sintético de Comunicação" }, // já existe
    { id: "00000000-0000-4000-8000-0000000000a3", email: "sec-saude-a@exemplo.test", name: "Secretária Sintética de Saúde" }, // já existe
    { id: U.secEduA, email: "sec-edu-a@exemplo.test", name: "Secretário Sintético de Educação" },
    { id: U.secCultA, email: "sec-cult-a@exemplo.test", name: "Secretária Sintética de Cultura" },
  ];
  for (const u of secUsers) {
    await db
      .insert(users)
      .values({ id: u.id, email: u.email, name: u.name, role: "leitor", passwordHash: null })
      .onConflictDoNothing();
    await db
      .insert(tenantUsers)
      .values({ tenantId: tenantA.id, userId: u.id, roleKey: "secretario_autorizado", scopeLevel: "municipal" })
      .onConflictDoNothing();
  }
  await db
    .insert(institutionMembers)
    .values([
      { institutionId: instRow.id, departmentId: depCom.id, userId: "00000000-0000-4000-8000-0000000000a2", roleKey: "secretario_autorizado" },
      { institutionId: instRow.id, departmentId: depSaude.id, userId: "00000000-0000-4000-8000-0000000000a3", roleKey: "secretario_autorizado" },
      { institutionId: instRow.id, departmentId: depEdu.id, userId: U.secEduA, roleKey: "secretario_autorizado" },
      { institutionId: instRow.id, departmentId: depCult.id, userId: U.secCultA, roleKey: "secretario_autorizado" },
    ])
    .onConflictDoNothing();

  /* ── Veículos sintéticos ── */
  const pubDefs = [
    { name: "Jornal Regional Oeste (TESTE)", slug: "jornal-regional-oeste-teste", kind: "parceiro" as const, tenantId: tenantA.id, externalDomain: "jornal-oeste.example" },
    { name: "Radar da Cidade (TESTE)", slug: "radar-da-cidade-teste", kind: "miniportal" as const, tenantId: tenantA.id },
  ];
  await db.insert(publishers).values(pubDefs).onConflictDoNothing();
  const pubOeste = (await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "jornal-regional-oeste-teste") }))!;
  const pubRadar = (await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "radar-da-cidade-teste") }))!;
  const pubParceiro = (await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab") }))!;
  const pubMatriz = (await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "portal-cotia-lab") }))!;

  /* ── Jornalistas sintéticos (5; participante SEM credenciamento) ── */
  const jDefs = [
    { id: U.jornalistaSaude, email: "jo-saude@exemplo.test", nome: "Jornalista de Saúde (TESTE)", specialties: ["saude"], editorias: ["saude"], coverage: { cityIds: [] } },
    { id: U.jornalistaEducacao, email: "jo-edu@exemplo.test", nome: "Jornalista de Educação (TESTE)", specialties: ["educacao"], editorias: ["educacao"], coverage: { cityIds: [] } },
    { id: U.jornalistaRegional, email: "jo-regional@exemplo.test", nome: "Jornalista Regional (TESTE)", specialties: ["cidades"], editorias: ["cidades"], coverage: { cityIds: [] } },
    { id: U.editorParceiro, email: "editor-parceiro@exemplo.test", nome: "Editor de Veículo Parceiro (TESTE)", specialties: [], editorias: [], coverage: { cityIds: [] } },
  ];
  for (const j of jDefs) {
    await db.insert(users).values({ id: j.id, email: j.email, name: j.nome, role: "leitor", passwordHash: null }).onConflictDoNothing();
    await db.insert(tenantUsers).values({ tenantId: tenantA.id, userId: j.id, roleKey: "jornalista", scopeLevel: "municipal" }).onConflictDoNothing();
    await db
      .insert(journalists)
      .values({
        userId: j.id,
        nomeProfissional: j.nome,
        status: "verificado",
        specialties: j.specialties,
        editorias: j.editorias,
        coverage: j.coverage,
      })
      .onConflictDoNothing();
  }
  const jSaude = (await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaSaude) }))!;
  const jEdu = (await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaEducacao) }))!;
  const jRegional = (await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaRegional) }))!;
  const jEditor = (await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.editorParceiro) }))!;

  await db
    .insert(journalistPublishers)
    .values([
      { journalistId: jSaude.id, publisherId: pubMatriz.id, role: "jornalista" },
      { journalistId: jEdu.id, publisherId: pubMatriz.id, role: "jornalista" },
      { journalistId: jRegional.id, publisherId: pubOeste.id, role: "jornalista" },
      { journalistId: jEditor.id, publisherId: pubParceiro.id, role: "editor" },
    ])
    .onConflictDoNothing();

  /* ── Releases sintéticos (6) ── */
  const relDefs = [
    {
      slug: "rel-vacinacao-teste",
      title: "[TESTE] Campanha de vacinação contra a gripe em Cotia",
      subtitle: "Material fictício de homologação",
      body: "A Prefeitura de Cotia (TESTE) informa que a campanha de vacinação é FICTÍCIA e existe apenas para homologação do sistema.",
      departmentId: depSaude.id,
      authorUserId: "00000000-0000-4000-8000-0000000000a3",
      categories: ["saude", "utilidade-publica"],
      tags: ["vacinacao", "saude"],
      status: "aprovado" as const,
    },
    {
      slug: "rel-cultura-teste",
      title: "[TESTE] Evento cultural fictício no centro de Cotia",
      subtitle: "Material fictício de homologação",
      body: "A Secretaria de Cultura (TESTE) anuncia evento FICTÍCIO para testes de distribuição temática.",
      departmentId: depCult.id,
      authorUserId: U.secCultA,
      categories: ["cultura", "eventos"],
      tags: ["evento"],
      status: "aprovado" as const,
    },
    {
      slug: "rel-educacao-teste",
      title: "[TESTE] Ação educacional fictícia na rede municipal",
      subtitle: "Material fictício de homologação",
      body: "A Secretaria de Educação (TESTE) divulga ação FICTÍCIA para testes da rede Educa.",
      departmentId: depEdu.id,
      authorUserId: U.secEduA,
      categories: ["educacao"],
      tags: ["educacao"],
      status: "aprovado" as const,
    },
    {
      slug: "rel-transito-teste",
      title: "[TESTE] Comunicado de trânsito fictício — interdição para obras",
      subtitle: "Material fictício de homologação",
      body: "Comunicado FICTÍCIO de interdição viária para testes de distribuição territorial.",
      departmentId: depCom.id,
      authorUserId: "00000000-0000-4000-8000-0000000000a2",
      categories: ["cidades", "transito"],
      tags: ["transito"],
      status: "aprovado" as const,
    },
    {
      slug: "rel-embargado-teste",
      title: "[TESTE] Release embargado até amanhã (fictício)",
      subtitle: "Embargo de homologação",
      body: "Conteúdo FICTÍCIO sob embargo — não pode ser exposto nem distribuído antes do fim do embargo.",
      departmentId: depCom.id,
      authorUserId: "00000000-0000-4000-8000-0000000000a2",
      categories: ["cidades"],
      tags: ["embargo"],
      status: "embargado" as const,
      embargoUntil: new Date(Date.now() + 24 * 3600 * 1000),
    },
    {
      slug: "rel-correcao-teste",
      title: "[TESTE] Release com correção posterior (v2 fictícia)",
      subtitle: "Histórico de versões de homologação",
      body: "Versão 1 FICTÍCIA — será corrigida pela v2.",
      departmentId: depSaude.id,
      authorUserId: "00000000-0000-4000-8000-0000000000a3",
      categories: ["saude"],
      tags: ["correcao"],
      status: "distribuido" as const,
    },
  ];
  for (const r of relDefs) {
    // Idempotência: título é a chave do seed (fixture) — pula se já existe.
    const existente = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, r.title),
    });
    if (existente) continue;
    const rows = await db
      .insert(pressReleases)
      .values({
        institutionId: instRow.id,
        departmentId: r.departmentId,
        authorUserId: r.authorUserId,
        territoryId: terCotia.id,
        title: r.title,
        subtitle: r.subtitle,
        bodyOriginal: r.body,
        status: r.status,
        embargoUntil: "embargoUntil" in r ? r.embargoUntil : null,
        categories: r.categories,
        tags: r.tags,
        currentVersion: 1,
      })
      .onConflictDoNothing()
      .returning({ id: pressReleases.id });
    if (rows.length > 0) {
      await db.insert(releaseVersions).values({
        releaseId: rows[0].id,
        version: 1,
        title: r.title,
        subtitle: r.subtitle,
        body: r.body,
        changeNote: "Texto original da fonte (v1).",
        authorUserId: r.authorUserId,
      });
    }
  }

  /* Release com correção posterior → v2 */
  const relCorrecao = await db.query.pressReleases.findFirst({
    where: (t, { eq }) => eq(t.title, "[TESTE] Release com correção posterior (v2 fictícia)"),
  });
  if (relCorrecao && relCorrecao.currentVersion === 1) {
    await db.insert(releaseVersions).values({
      releaseId: relCorrecao.id,
      version: 2,
      title: relCorrecao.title,
      subtitle: relCorrecao.subtitle,
      body: "Versão 2 FICTÍCIA — texto CORRIGIDO mantém o original preservado na v1.",
      changeNote: "Correção de homologação: número ajustado (fictício).",
      authorUserId: relCorrecao.authorUserId,
    });
    await db
      .update(pressReleases)
      .set({ currentVersion: 2, status: "corrigido" })
      .where(eq(pressReleases.id, relCorrecao.id));
  }

  /* ── Credenciamento com escopo (jornalista de saúde × município Cotia) ── */
  const credRows = await db
    .insert(journalistCredentials)
    .values({
      journalistId: jSaude.id,
      kind: "municipio",
      refId: terCotia.id,
      finalidade: "Cobertura de campanhas de saúde (fictícia)",
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 90 * 24 * 3600 * 1000),
      status: "aprovado",
      decidedAt: new Date(),
    })
    .onConflictDoNothing()
    .returning({ id: journalistCredentials.id });
  void credRows;

  // eslint-disable-next-line no-console
  console.log(
    `[seed-journalistic] OK — instituição TESTE + 4 secretarias · 4 veículos · 4 jornalistas ` +
      `(participante SEM credenciamento) · 6 releases · 12 redes temáticas · tudo FICTÍCIO.`
  );
}

if (process.argv[1]?.endsWith("seed-journalistic.ts")) {
  seedJournalisticLab()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed-journalistic] FALHA:", err);
      process.exit(1);
    });
}

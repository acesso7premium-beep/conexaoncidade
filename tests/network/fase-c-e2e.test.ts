/**
 * NETWORK FASE C — TESTES E2E INTEGRADOS (§40 TESTE 01–20).
 *
 * Rodam contra o banco de DEV (conexao_network_b) com os seeds
 * sintéticos. Exigem DATABASE_URL. NUNCA produção.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, count } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import { seedJournalisticLab } from "@/lib/network/seed-journalistic";
import {
  deliveryAttempts,
  editorialDecisions,
  journalistCredentials,
  pressReleases,
  promotionEvents,
  releaseRecipients,
  releaseVersions,
  clippingRecords,
} from "@/lib/db/schema/journalistic";
import {
  departments,
  institutionMembers,
  journalistPublishers,
  journalists,
  publishers,
  tenants,
} from "@/lib/db/schema/network";
import { users } from "@/lib/db/schema/community";
import { articles } from "@/lib/db/schema/editorial";
import { createRelease, addReleaseVersion, approveRelease, revokeRelease, isEmbargoed, listVisibleReleases } from "@/lib/network/release-service";
import { distributeRelease, runPendingDeliveries, cancelFutureDeliveries } from "@/lib/network/distribution";
import { recordClipping, clippingReport, updateClippingStatus } from "@/lib/network/clipping";
import { createPromotion, trackPromotionEvent, promotionMetrics, issueClickToken, verifyClickToken, validatePromotionTarget } from "@/lib/network/promotion";
import { seedThematicNetworks, provisionEdition, listEditions, THEMATIC_NETWORKS } from "@/lib/network/thematic";
import { generateWebhookSecret, signWebhook, verifyWebhook } from "@/lib/network/webhooks";
import { requestCredential, decideCredential, activeCredentials } from "@/lib/network/credentials";
import { listVisibleArticles } from "@/lib/network/content";
import { runWithTenantContext, getTenantContext, type TenantContext } from "@/lib/network/tenant-context";
import { assertSameTenant, TenantNotFoundError } from "@/lib/network/guards";

const hasDb = Boolean(process.env.DATABASE_URL);
const skip = hasDb ? describe : describe.skip;

const U = {
  secComA: "00000000-0000-4000-8000-0000000000a2",
  secSaudeA: "00000000-0000-4000-8000-0000000000a3",
  secEduA: "00000000-0000-4000-8000-0000000000e1",
  secCultA: "00000000-0000-4000-8000-0000000000e2",
  jornalistaSaude: "00000000-0000-4000-8000-0000000000f1",
  jornalistaEducacao: "00000000-0000-4000-8000-0000000000f2",
  jornalistaRegional: "00000000-0000-4000-8000-0000000000f3",
  editorParceiro: "00000000-0000-4000-8000-0000000000f4",
  participanteA: "00000000-0000-4000-8000-0000000000a5",
} as const;

let tenantAId: string;
let tenantBId: string;

function ctxFor(tenantId: string, roleKey: string): TenantContext {
  return {
    tenantId,
    tenantSlug: "lab",
    siteId: null,
    userId: "user-1",
    memberships: [{ tenantId, roleKey, scopeLevel: "municipal", scopeTerritoryId: null }],
    portalRole: null,
  };
}

skip("FASE C — cenários E2E (§40)", () => {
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
    /* banco DEV descartável — sem limpeza */
  });

  it("TESTE 01 — cadastro institucional com isolamento entre órgãos", async () => {
    const db = getDb()!;
    const inst = await db.query.institutions.findFirst({
      where: (t, { eq }) => eq(t.slug, "pref-cotia-teste"),
    });
    expect(inst).toBeTruthy();
    expect(inst!.tipo).toBe("prefeitura");
    const deps = await db.select().from(departments).where(eq(departments.institutionId, inst!.id));
    expect(deps).toHaveLength(4);
    // Secretário de Saúde só tem vínculo com a secretaria de Saúde da instituição TESTE:
    const vinculos = await db.select().from(institutionMembers).where(
      and(eq(institutionMembers.userId, U.secSaudeA), eq(institutionMembers.institutionId, inst!.id))
    );
    expect(vinculos).toHaveLength(1);
    expect(vinculos[0].departmentId).toBe(deps.find((d) => d.slug === "saude-teste")!.id);
  });

  it("TESTE 02 — distribuição regional: saúde → destinatários elegíveis", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Campanha de vacinação contra a gripe em Cotia"),
    });
    expect(release).toBeTruthy();
    await db.update(pressReleases).set({ status: "aprovado" }).where(eq(pressReleases.id, release!.id));
    // Reset determinístico entre execuções:
    await db.delete(releaseRecipients).where(eq(releaseRecipients.releaseId, release!.id));
    const jSaude = await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaSaude) });
    const jEdu = await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaEducacao) });
    // Elegibilidade transparente: SAÚDE entra; educação NÃO (sem motivos):
    const { selectRecipients } = await import("@/lib/network/distribution");
    const elegiveis = selectRecipients(
      [
        { kind: "jornalista" as const, id: jSaude!.id, channels: ["painel"], reasons: ["especialidade:saude"] },
        { kind: "jornalista" as const, id: jEdu!.id, channels: ["painel"], reasons: [] },
      ],
      release!
    );
    expect(elegiveis).toHaveLength(1);
    const result = await distributeRelease(release!.id, elegiveis);
    expect(result.blocked).toBe(false);
    expect(result.created + result.skipped).toBe(1); // idempotente entre execuções
    const recipientes = await db.select().from(releaseRecipients).where(eq(releaseRecipients.releaseId, release!.id));
    expect(recipientes).toHaveLength(1);
    expect(recipientes[0].recipientId).toBe(jSaude!.id);
  });

  it("TESTE 03 — distribuição temática: educação → rede Educa", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Ação educacional fictícia na rede municipal"),
    });
    await db.update(pressReleases).set({ status: "aprovado" }).where(eq(pressReleases.id, release!.id));
    await db.delete(releaseRecipients).where(eq(releaseRecipients.releaseId, release!.id));
    const redeEduca = await db.query.thematicNetworks.findFirst({ where: (t, { eq }) => eq(t.key, "educa") });
    expect(redeEduca).toBeTruthy();
    const terCotia = await db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "cotia") });
    const { provisioned } = await provisionEdition("educa", terCotia!.id);
    expect(typeof provisioned).toBe("boolean"); // idempotente: false quando já existe
    const edicoes = await listEditions("educa");
    expect(edicoes.length).toBeGreaterThanOrEqual(1);
    const result = await distributeRelease(release!.id, [
      { kind: "rede_tematica", id: redeEduca!.id, channels: ["painel"], reasons: ["categoria:educacao"] },
    ]);
    expect(result.created + result.skipped).toBe(1); // idempotente entre execuções
  });

  it("TESTE 04 — publicação editorial: recebe → decide → publica", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Campanha de vacinação contra a gripe em Cotia"),
    });
    const jSaude = await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaSaude) });
    const pubMatriz = await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "portal-cotia-lab") });
    const slugUnico = `teste-materia-vacinacao-${Date.now().toString(36)}`;
    const [artigo] = await db.insert(articles).values({
      title: "[TESTE] Matéria publicada a partir do release de vacinação",
      slug: slugUnico,
      content: "<p>Matéria FICTÍCIA de homologação — derivada de release autorizado.</p>",
      status: "publicada",
      publishedAt: new Date(),
    }).returning({ id: articles.id, title: articles.title });
    const [decisao] = await db.insert(editorialDecisions).values({
      releaseId: release!.id,
      articleId: artigo.id,
      journalistId: jSaude!.id,
      publisherId: pubMatriz!.id,
      decision: "publicado",
      publishedUrl: "https://portal.conexaolab.test/noticia/teste-materia-vacinacao",
    }).returning({ id: editorialDecisions.id });
    expect(decisao.id).toBeTruthy();
    // Clipping registrado a partir da publicação confirmada:
    const clip = await recordClipping({
      releaseId: release!.id,
      institutionId: release!.institutionId,
      departmentId: release!.departmentId,
      publisherId: pubMatriz!.id,
      journalistId: jSaude!.id,
      title: artigo.title,
      url: "https://portal.conexaolab.test/noticia/teste-materia-vacinacao",
      publishedAt: new Date(),
      source: "manual",
    });
    expect(clip.id).toBeTruthy();
  });

  it("TESTE 05 — veículo independente + importação autorizada (SSRF protegida)", async () => {
    const db = getDb()!;
    const parceiro = await db.query.publishers.findFirst({
      where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab"),
    });
    expect(parceiro!.externalDomain).toBe("noticias-do-amanha.example");
    const { validateExternalUrl } = await import("@/lib/network/ssrf-guard");
    expect(() => validateExternalUrl("https://noticias-do-amanha.example/feed.xml")).not.toThrow();
    expect(() => validateExternalUrl("https://localhost/feed.xml")).toThrow();
  });

  it("TESTE 06 — News Boost encaminha ao endereço ORIGINAL", async () => {
    const db = getDb()!;
    const parceiro = await db.query.publishers.findFirst({
      where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab"),
    });
    const promo = await createPromotion({ kind: "portal", publisherId: parceiro!.id });
    await db.update((await import("@/lib/db/schema/journalistic")).newsPromotions)
      .set({ status: "ativa" })
      .where(eq((await import("@/lib/db/schema/journalistic")).newsPromotions.id, promo.id));
    const destino = "https://noticias-do-amanha.example/noticia/1";
    const destinoUrl = validatePromotionTarget(destino);
    expect(destinoUrl.hostname).toBe("noticias-do-amanha.example");
    expect(destinoUrl.pathname).toBe("/noticia/1");
    const trackedDedupeKey = `teste-06-click-${Date.now().toString(36)}`;
    const tracked = await trackPromotionEvent({
      promotionId: promo.id,
      kind: "click",
      tenantId: tenantAId,
      targetUrl: destino,
      dedupeKey: trackedDedupeKey,
    });
    expect(tracked.valid).toBe(true);
    // Clique duplicado é rejeitado (antifraude):
    const dup = await trackPromotionEvent({
      promotionId: promo.id,
      kind: "click",
      tenantId: tenantAId,
      targetUrl: destino,
      dedupeKey: trackedDedupeKey,
    });
    expect(dup.valid).toBe(false);
    expect(dup.invalidReason).toBe("duplicado");
    // Destino malicioso é bloqueado:
    const mal = await trackPromotionEvent({
      promotionId: promo.id,
      kind: "click",
      targetUrl: "https://127.0.0.1/steal",
    });
    expect(mal.valid).toBe(false);
    expect(mal.invalidReason).toContain("segurança");
  });

  it("TESTE 07 — promoção de portal com interação válida registrada", async () => {
    const db = getDb()!;
    const parceiro = await db.query.publishers.findFirst({
      where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab"),
    });
    const promo = await createPromotion({ kind: "portal", publisherId: parceiro!.id });
    await trackPromotionEvent({ promotionId: promo.id, kind: "impression", tenantId: tenantAId });
    const metrics = await promotionMetrics(promo.id);
    expect(metrics.impressions).toBe(1);
    expect(metrics.clicks).toBe(0);
    expect(metrics.ctr).toBe(0);
  });

  it("TESTE 08 — clipping com evidência no painel institucional", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Comunicado de trânsito fictício — interdição para obras"),
    });
    const pub = await db.query.publishers.findFirst({ where: (t, { eq }) => eq(t.slug, "jornal-regional-oeste-teste") });
    const clip = await recordClipping({
      releaseId: release!.id,
      institutionId: release!.institutionId,
      publisherId: pub!.id,
      title: "[TESTE] Obras interditam via (fictício)",
      url: "https://jornal-oeste.example/obras",
      publishedAt: new Date(),
      evidence: { screenshotRef: "evidencia-sintetica-001" },
      source: "url_registrada",
    });
    const report = await clippingReport(release!.id);
    expect(report.total).toBeGreaterThanOrEqual(1); // acumula entre execuções
    expect(report.publicados).toBeGreaterThanOrEqual(1);
    await updateClippingStatus(clip.id, "publicacao_pendente_verificacao");
    const report2 = await clippingReport(release!.id);
    expect(report2.publicados).toBeGreaterThanOrEqual(1);
  });

  it("TESTE 09 — embargo impede exposição e distribuição", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Release embargado até amanhã (fictício)"),
    });
    expect(isEmbargoed(release!)).toBe(true);
    const result = await distributeRelease(release!.id, [
      { kind: "jornalista", id: "00000000-0000-4000-8000-0000000000f1", channels: ["painel"], reasons: ["x"] },
    ]);
    expect(result.blocked).toBe(true);
    expect(result.reason).toBe("embargado");
    const visiveis = await listVisibleReleases();
    expect(visiveis.find((v) => (v as { id: string }).id === release!.id)).toBeUndefined();
  });

  it("TESTE 10 — correção preserva original e mantém histórico", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Release com correção posterior (v2 fictícia)"),
    });
    const versoes = await db.select().from(releaseVersions).where(eq(releaseVersions.releaseId, release!.id));
    expect(versoes).toHaveLength(2);
    expect(versoes[0].version).toBe(1);
    expect(versoes[1].version).toBe(2);
    // ORIGINAL intacto:
    expect(release!.bodyOriginal).toContain("Versão 1 FICTÍCIA");
    // v2 tem a correção:
    expect(versoes[1].body).toContain("CORRIGIDO");
  });

  it("TESTE 11 — isolamento: secretaria não acessa dados de outro órgão/tenant", async () => {
    const db = getDb()!;
    await runWithTenantContext(ctxFor(tenantAId, "secretario_autorizado"), async () => {
      expect(() => assertSameTenant(tenantBId)).toThrow(TenantNotFoundError);
    });
    // Secretário de Saúde não tem vínculo com a secretaria de Cultura (TESTE):
    const inst = await db.query.institutions.findFirst({
      where: (t, { eq }) => eq(t.slug, "pref-cotia-teste"),
    });
    const vinculos = await db.select().from(institutionMembers).where(
      and(eq(institutionMembers.userId, U.secSaudeA), eq(institutionMembers.institutionId, inst!.id))
    );
    const deps = await db.select().from(departments).where(eq(departments.institutionId, inst!.id));
    const cult = deps.find((d) => d.slug === "cultura-teste")!;
    expect(vinculos.some((v) => v.departmentId === cult.id)).toBe(false);
  });

  it("TESTE 12 — participante comum não recebe privilégios de jornalista", async () => {
    const db = getDb()!;
    const participante = await db.query.journalists.findFirst({
      where: (t, { eq }) => eq(t.userId, U.participanteA),
    });
    expect(participante).toBeUndefined(); // sem identidade jornalística
    const creds = await db.select().from(journalistCredentials).where(eq(journalistCredentials.journalistId, "00000000-0000-0000-0000-000000000000"));
    expect(creds).toHaveLength(0);
    // RBAC: participante não acessa releases/credenciamento:
    const { canOperate } = await import("@/lib/network/rbac");
    expect(canOperate("participante", "content", "publish")).toBe(false);
  });

  it("TESTE 13 — privacidade: nome do titular fora da identidade pública", async () => {
    const db = getDb()!;
    const { sites, brands } = await import("@/lib/db/schema/network");
    const miniportal = await db.query.sites.findFirst({
      where: (t, { eq }) => eq(t.slug, "radar-do-amanha-lab"),
    });
    const dono = await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, U.participanteA) });
    const { containsPersonalData } = await import("@/lib/network/privacy");
    const hits = containsPersonalData(
      { publicIdentity: miniportal!.publicIdentity, slug: miniportal!.slug },
      { name: dono?.name, email: dono?.email }
    );
    expect(hits).toEqual([]);
    const marca = await db.query.brands.findFirst({ where: (t, { eq }) => eq(t.siteId, miniportal!.id) });
    expect(JSON.stringify(marca)).not.toContain("Zuleica");
    void brands;
  });

  it("TESTE 14 — contratos RSS/API/webhook com fixtures", async () => {
    const { partnerIntegrations } = await import("@/lib/db/schema/journalistic");
    const db = getDb()!;
    const parceiro = await db.query.publishers.findFirst({
      where: (t, { eq }) => eq(t.slug, "noticias-do-amanha-lab"),
    });
    const { secretHash } = generateWebhookSecret();
    const [integ] = await db.insert(partnerIntegrations).values({
      publisherId: parceiro!.id,
      kind: "webhook",
      endpoint: "https://noticias-do-amanha.example/hook",
      webhookSecretHash: secretHash,
      status: "ativo",
    }).returning({ id: partnerIntegrations.id });
    expect(integ.id).toBeTruthy();
    // Fixture RSS valida URL (SSRF):
    const { validateExternalUrl } = await import("@/lib/network/ssrf-guard");
    expect(() => validateExternalUrl("https://jornal-oeste.example/rss.xml")).not.toThrow();
  });

  it("TESTE 15 — antifraude: webhook falsificado e métricas manipuladas rejeitadas", async () => {
    const { secret } = generateWebhookSecret();
    const ts = String(Date.now());
    const body = JSON.stringify({ releaseId: "x", status: "publicado" });
    const assinado = signWebhook(secret, ts, body);
    expect(verifyWebhook(secret, ts, body, assinado)).toBe(true);
    // Assinatura errada:
    expect(verifyWebhook(secret, ts, body, "AAAA")).toBe(false);
    // Replay (timestamp antigo):
    const antigo = String(Date.now() - 10 * 60_000);
    expect(verifyWebhook(secret, antigo, body, signWebhook(secret, antigo, body))).toBe(false);
    // Corpo adulterado:
    expect(verifyWebhook(secret, ts, body + "x", assinado)).toBe(false);
    // Token de clique adulterado:
    const token = issueClickToken("p", "segredo-dev");
    expect(verifyClickToken(token.replace(/^./, "X"), "segredo-dev")).toBeNull();
  });

  it("TESTE 16 — rollback cobre as tabelas da FASE C", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sql = readFileSync(resolve(process.cwd(), "drizzle/0013_journalistic_network.rollback.sql"), "utf8");
    for (const tabela of [
      "clipping_records", "thematic_editions", "thematic_networks", "partner_integrations",
      "promotion_events", "news_promotions", "journalist_credentials", "editorial_decisions",
      "delivery_attempts", "release_recipients", "release_assets", "media_assets",
      "release_versions", "press_releases",
    ]) {
      expect(sql).toContain(tabela);
    }
  });

  it("TESTE 19 — concorrência: distribuições simultâneas não duplicam entregas", async () => {
    const db = getDb()!;
    const release = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Evento cultural fictício no centro de Cotia"),
    });
    await db.update(pressReleases).set({ status: "aprovado" }).where(eq(pressReleases.id, release!.id));
    await db.delete(releaseRecipients).where(eq(releaseRecipients.releaseId, release!.id));
    const jRegional = await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaRegional) });
    const recipients: import("@/lib/network/distribution").EligibleRecipient[] = [
      { kind: "jornalista", id: jRegional!.id, channels: ["painel"], reasons: ["cultura"] },
    ];
    const [r1, r2] = await Promise.all([
      distributeRelease(release!.id, recipients),
      distributeRelease(release!.id, recipients),
    ]);
    const total = r1.created + r2.created;
    expect(total).toBeLessThanOrEqual(1); // nunca mais que 1 (unique constraint)
    // Invariante forte: exatamente 1 linha para o par release×destinatário:
    const rows = await db.select({ n: count() }).from(releaseRecipients).where(eq(releaseRecipients.releaseId, release!.id));
    expect(Number(rows[0].n)).toBe(1);
  });

  it("TESTE 20 — release compartilhado não abre dados privados do tenant emissor", async () => {
    // A distribuição de um release NÃO expõe releases rascunhos/embargados
    // nem outros dados do tenant emissor a destinatários:
    const visiveis = await listVisibleReleases();
    for (const v of visiveis) {
      expect((v as { title: string }).title).not.toContain("embargado");
    }
    const db = getDb()!;
    const embargado = await db.query.pressReleases.findFirst({
      where: eq(pressReleases.title, "[TESTE] Release embargado até amanhã (fictício)"),
    });
    const visiveisIds = visiveis.map((v) => (v as { id: string }).id);
    expect(visiveisIds).not.toContain(embargado!.id);
    // Conteúdo de OUTRO tenant segue isolado:
    await runWithTenantContext(ctxFor(tenantAId, "admin_municipal"), async () => {
      expect(() => assertSameTenant(tenantBId)).toThrow(TenantNotFoundError);
    });
  });

  it("TESTE 12b — credenciamento com escopo definido (município + período)", async () => {
    const db = getDb()!;
    const jSaude = await db.query.journalists.findFirst({ where: (t, { eq }) => eq(t.userId, U.jornalistaSaude) });
    const terCotia = await db.query.territories.findFirst({ where: (t, { eq }) => eq(t.slug, "cotia") });
    const ativas = await activeCredentials(jSaude!.id);
    expect(ativas).toHaveLength(1);
    expect((ativas[0] as { kind: string }).kind).toBe("municipio");
    expect((ativas[0] as { refId: string }).refId).toBe(terCotia!.id);
    // Revogação:
    const credId = (ativas[0] as { id: string }).id;
    await decideCredential(credId, "revogado", "00000000-0000-4000-8000-0000000000a1");
    const depois = await activeCredentials(jSaude!.id);
    expect(depois).toHaveLength(0);
    // Restaura para os demais testes:
    await db.update(journalistCredentials).set({ status: "aprovado" }).where(eq(journalistCredentials.id, credId));
    void terCotia;
  });
});

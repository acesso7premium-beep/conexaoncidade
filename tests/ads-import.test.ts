/**
 * IMPORTAÇÃO JSON DE PUBLICIDADE (PRT 024 FASE E — E2) — testes.
 *
 * Unitários (sempre): validação de forma do documento.
 * Integração (lab, dados descartáveis com tag única): importação completa,
 * idempotência, erros por item, referência a anunciante pré-existente.
 * Limpeza total no afterAll (só o que este arquivo criou).
 */
import { and, eq } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema/editorial";
import {
  adCampaigns,
  adCampaignSlots,
  adCoupons,
  adCreatives,
  adProductPrices,
  adProducts,
  adSlots,
  advertisers,
} from "@/lib/db/schema/business";
import { users } from "@/lib/db/schema/community";
import { importAdsJson, validateAdsImportShape } from "@/lib/services/ads-import";

/* ─────────────────────────── unitários puros ─────────────────────────── */

describe("ads-import — forma do documento (sem banco)", () => {
  it("rejeita não-objeto, versão ausente e versão ≠ 1", () => {
    expect(validateAdsImportShape(null).ok).toBe(false);
    expect(validateAdsImportShape([]).ok).toBe(false);
    expect(validateAdsImportShape({}).ok).toBe(false);
    expect(validateAdsImportShape({ versao: 2 }).ok).toBe(false);
  });

  it("aceita versão 1 (seções vazias são válidas)", () => {
    expect(validateAdsImportShape({ versao: 1 }).ok).toBe(true);
  });

  it("rejeita seção que não é lista", () => {
    expect(validateAdsImportShape({ versao: 1, anunciantes: "x" }).ok).toBe(false);
    expect(validateAdsImportShape({ versao: 1, campanhas: { a: 1 } }).ok).toBe(false);
  });
});

/* ─────────────────────────── integração (lab) ─────────────────────────── */

loadEnv({ path: ".env.local" });
const HAS_DB = Boolean(process.env.DATABASE_URL);
const dbSuite = HAS_DB ? describe : describe.skip;

dbSuite("ads-import — importação no banco do lab (dados descartáveis)", () => {
  const TAG = `e2ads-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const actor = { actorId: "", actorRole: "editor" };
  const NOME = `Anunciante ${TAG}`;
  const DOC = `doc-${TAG}`;
  const COD = `POS-${TAG}`.slice(0, 30);
  const SLUG = `prod-${TAG}`;
  const CAMP = `Campanha ${TAG}`;
  const CUP = `CUP-${TAG}`.slice(0, 30);

  const docBase = {
    versao: 1,
    anunciantes: [{ nome: NOME, documento: DOC, cidade: "Cotia" }],
    posicoes: [{ codigo: COD, nome: `Posição ${TAG}`, pagina: "home" }],
    produtos: [{ nome: `Produto ${TAG}`, slug: SLUG }],
    precos: [{ produto_slug: SLUG, periodo_dias: 30, preco_centavos: 19900 }],
    campanhas: [
      {
        nome: CAMP,
        anunciante_documento: DOC,
        produto_slug: SLUG,
        status: "rascunho",
        criativos: [{ nome: "Criativo principal", tipo: "banner", viewport: "all" }],
        posicoes: [COD],
      },
    ],
    cupons: [{ codigo: CUP, desconto: "10%", produto_slug: SLUG }],
  };

  beforeAll(async () => {
    const db = getDb();
    if (!db) throw new Error("Banco indisponível no teste de integração.");
    const [row] = await db
      .insert(users)
      .values({
        email: `${TAG}@teste.com`,
        name: "Importador de Teste E2",
        provider: "conexao_id",
        role: "editor",
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    const found =
      row ?? (await db.query.users.findFirst({ where: eq(users.email, `${TAG}@teste.com`) }));
    if (!found) throw new Error("Falha ao criar usuário de teste.");
    actor.actorId = found.id;
  });

  afterAll(async () => {
    const db = getDb();
    if (!db) return;
    const camp = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.name, CAMP) });
    if (camp) {
      await db.delete(adCampaigns).where(eq(adCampaigns.id, camp.id)); // cascata criativos+vínculos
    }
    const prod = await db.query.adProducts.findFirst({ where: eq(adProducts.slug, SLUG) });
    if (prod) await db.delete(adProducts).where(eq(adProducts.id, prod.id)); // cascata preços
    await db.delete(adCoupons).where(eq(adCoupons.code, CUP));
    await db.delete(advertisers).where(eq(advertisers.document, DOC));
    await db.delete(adSlots).where(eq(adSlots.code, COD));
    await db.delete(auditLogs).where(
      and(eq(auditLogs.entityType, "ad_import"), eq(auditLogs.actorId, actor.actorId))
    );
    await db.delete(users).where(eq(users.id, actor.actorId));
  });

  it("importa documento completo com contagens corretas", async () => {
    const result = await importAdsJson(actor, docBase);
    expect(result.ok).toBe(true);
    expect(result.erros).toEqual([]);
    expect(result.importados).toEqual({
      anunciantes: 1,
      posicoes: 1,
      produtos: 1,
      precos: 1,
      campanhas: 1,
      criativos: 1,
      vinculos: 1,
      cupons: 1,
    });
  });

  it("reimportar o MESMO documento não duplica (idempotência)", async () => {
    const result = await importAdsJson(actor, docBase);
    expect(result.ok).toBe(true);
    expect(result.importados.anunciantes).toBe(0);
    expect(result.importados.campanhas).toBe(0);
    // campanha existente pula os filhos (criativo+vínculo): 6 ignorados
    expect(result.ignorados.length).toBe(6);
  });

  it("referência a anunciante pré-existente fora do documento resolve no banco", async () => {
    const result = await importAdsJson(actor, {
      versao: 1,
      campanhas: [{ nome: `${CAMP} externa`, anunciante_documento: DOC }],
    });
    expect(result.ok).toBe(true);
    expect(result.erros).toEqual([]);
    expect(result.importados.campanhas).toBe(1);
    // limpeza da campanha extra
    const db = getDb()!;
    await db.delete(adCampaigns).where(eq(adCampaigns.name, `${CAMP} externa`));
  });

  it("item inválido é reportado sem impedir os válidos", async () => {
    const result = await importAdsJson(actor, {
      versao: 1,
      anunciantes: [{ nome: `${NOME} dois`, documento: `${DOC}-2` }],
      campanhas: [
        {
          nome: `${CAMP} inválida`,
          anunciante_documento: `${DOC}-2`,
          posicoes: ["POS-INEXISTENTE-000"],
        },
        {
          nome: `${CAMP} válida`,
          anunciante_documento: `${DOC}-2`,
          status: "ativa",
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.importados.anunciantes).toBe(1);
    expect(result.importados.campanhas).toBe(1); // só a válida (inválida NÃO gravada — contrato)
    const erro = result.erros.find((e) => e.tipo === "campanha");
    expect(erro?.motivo).toContain("não existe");

    // limpeza
    const db = getDb()!;
    for (const n of [`${CAMP} válida`, `${CAMP} inválida`]) {
      const c = await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.name, n) });
      if (c) await db.delete(adCampaigns).where(eq(adCampaigns.id, c.id));
    }
    await db.delete(advertisers).where(eq(advertisers.document, `${DOC}-2`));
  });

  it("status/modelo inválidos são erros por item", async () => {
    const result = await importAdsJson(actor, {
      versao: 1,
      campanhas: [
        { nome: `${CAMP} st`, anunciante_documento: DOC, status: "inexistente" },
        { nome: `${CAMP} md`, anunciante_documento: DOC, modelo: "holograma" },
      ],
    });
    expect(result.importados.campanhas).toBe(0);
    expect(result.erros.filter((e) => e.tipo === "campanha").length).toBe(2);
  });
});

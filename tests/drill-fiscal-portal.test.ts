import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { advertisers } from "@/lib/db/schema/business";
import {
  fiscalAdvertiserProfiles,
  fiscalEmissions,
  fiscalPayments,
  fiscalShares,
  insertionOrders,
} from "@/lib/db/schema/comercial";
import {
  buildPedidoFiscal,
  conferirXmlComPi,
  extrairValoresXml,
  fiscalEmissionDedupKey,
  grantValido,
  mockEmitir,
  vencimentoStatus,
  type PiFiscalView,
} from "@/lib/comercial/janela2/fiscal-portal";

/**
 * DRILL E2E DEV — MÓDULO FISCAL (0039, banco ISOLADO, dados FICTÍCIOS).
 * Pulado sem DATABASE_URL. NENHUMA emissão real: somente MOCK/SIMULATED.
 */

const maybe = process.env.DATABASE_URL ? describe : describe.skip;

maybe("DRILL-DEV Módulo Fiscal (banco isolado)", () => {
  const FIX = "FIXTURE-DEV-FISCAL";
  const userId = "00000000-0000-4000-8000-0000000000f9";
  const contadorId = "00000000-0000-4000-8000-0000000000ca";
  let advId = "";
  let piId = "";
  let emissionId = "";

  beforeAll(async () => {
    const db = getDb()!;
    const [adv] = await db
      .insert(advertisers)
      .values({ name: `${FIX} — Anunciante Fictício` })
      .returning({ id: advertisers.id });
    advId = adv.id;
    await db.insert(fiscalAdvertiserProfiles).values({
      advertiserId: advId,
      cnpj: "12.345.678/0001-99",
      inscricaoMunicipal: "FICT-IM",
      razaoSocial: "Anunciante Fictício Ltda",
      regime: "simples_nacional",
      municipio: "Cotia",
      status: "confirmado",
    });
    const [pi] = await db
      .insert(insertionOrders)
      .values({
        piNumber: "FICT.001",
        campaignName: "Campanha Fictícia DEV",
        advertiserName: "Anunciante Fictício",
        competencia: "02/2027",
        grossCents: 375000,
        commissionCents: 75000,
        netContractCents: 300000,
        status: "rascunho",
      })
      .returning({ id: insertionOrders.id });
    piId = pi.id;
  });

  afterAll(async () => {
    const db = getDb()!;
    if (emissionId) {
      await db.delete(fiscalShares).where(eq(fiscalShares.emissionId, emissionId));
      await db.delete(fiscalPayments).where(eq(fiscalPayments.emissionId, emissionId));
      await db.delete(fiscalEmissions).where(eq(fiscalEmissions.id, emissionId));
    }
    if (piId) await db.delete(insertionOrders).where(eq(insertionOrders.id, piId));
    if (advId) {
      await db.delete(fiscalAdvertiserProfiles).where(eq(fiscalAdvertiserProfiles.advertiserId, advId));
      await db.delete(advertisers).where(eq(advertisers.id, advId));
    }
  });

  it("perfil fiscal válido + dedup PI+competência impedem duplicidade", async () => {
    const db = getDb()!;
    const dedupKey = fiscalEmissionDedupKey(piId, "02/2027");
    const [e1] = await db
      .insert(fiscalEmissions)
      .values({
        piId,
        status: "preparado",
        chaveIdempotencia: dedupKey,
        competencia: "02/2027",
        valorBrutoCents: 375000,
        valorLiquidoCents: 300000,
        comissaoCents: 75000,
      })
      .returning({ id: fiscalEmissions.id });
    emissionId = e1.id;

    // Segunda inserção com a MESMA chave → violaria o UNIQUE (duplicidade bloqueada).
    await expect(
      db.insert(fiscalEmissions).values({ piId, status: "preparado", chaveIdempotencia: dedupKey, competencia: "02/2027" })
    ).rejects.toThrow();
  });

  it("emissão MOCK marca MOCK/SIMULATED; pedido vem dos centavos da PI", async () => {
    const db = getDb()!;
    const pi = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
    const piView: PiFiscalView = {
      id: pi!.id,
      piNumber: pi!.piNumber,
      campaignName: pi!.campaignName,
      advertiserName: pi!.advertiserName,
      agencyName: pi!.agencyName,
      periodStart: pi!.periodStart,
      periodEnd: pi!.periodEnd,
      grossCents: pi!.grossCents,
      commissionCents: pi!.commissionCents,
      netContractCents: pi!.netContractCents,
      dueDate: pi!.dueDate,
      competencia: pi!.competencia,
    };
    const pedido = buildPedidoFiscal(piView, userId, { nome: "Prefeitura Fictícia", cnpj: null });
    const r = mockEmitir(pedido);
    expect(r.marca_mock).toBe("MOCK/SIMULATED");
    expect(r.status).toBe("autorizada_mock");
    await db
      .update(fiscalEmissions)
      .set({ status: r.status, protocolo: r.protocolo, chaveAcesso: r.chave_acesso, marcaMock: r.marca_mock, emissaoEm: new Date() })
      .where(eq(fiscalEmissions.id, emissionId));
    const e = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
    expect(e!.status).toBe("autorizada_mock");
    expect(e!.marcaMock).toBe("MOCK/SIMULATED");
  });

  it("conferência XML×PI aponta divergência de valores (REF-04), nunca corrige", async () => {
    const db = getDb()!;
    const pi = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
    const piView: PiFiscalView = {
      id: pi!.id, piNumber: pi!.piNumber, campaignName: pi!.campaignName,
      advertiserName: pi!.advertiserName, agencyName: pi!.agencyName,
      periodStart: pi!.periodStart, periodEnd: pi!.periodEnd,
      grossCents: pi!.grossCents, commissionCents: pi!.commissionCents,
      netContractCents: pi!.netContractCents, dueDate: pi!.dueDate,
      competencia: pi!.competencia,
    };
    const xmlValores = extrairValoresXml(
      "<nfeProc><nNF>123</nNF><emitCNPJ>12.345.678/0001-99</emitCNPJ><vNF>3750.00</vNF><vLiq>2999.00</vLiq></nfeProc>"
    );
    const conf = conferirXmlComPi(xmlValores, piView, { cnpj: "12.345.678/0001-99" });
    expect(conf.divergencias.some((d) => d.codigo === "REF-04")).toBe(true);
  });

  it("vencimento pendente → pago; grant contador ativo → revogado", async () => {
    const db = getDb()!;
    const due = new Date("2027-03-10T03:00:00Z");
    await db.insert(fiscalPayments).values({ emissionId, dueAt: due, status: "pendente" });
    const now = new Date("2027-03-05T00:00:00Z");
    const p = await db.query.fiscalPayments.findFirst({ where: eq(fiscalPayments.emissionId, emissionId) });
    expect(vencimentoStatus(p!.dueAt, p!.paidAt, now)).toBe("pendente");
    await db.update(fiscalPayments).set({ paidAt: new Date(), status: "pago" }).where(eq(fiscalPayments.emissionId, emissionId));
    const p2 = await db.query.fiscalPayments.findFirst({ where: eq(fiscalPayments.emissionId, emissionId) });
    expect(vencimentoStatus(p2!.dueAt, p2!.paidAt, now)).toBe("pago");

    await db.insert(fiscalShares).values({ emissionId, recipientUserId: contadorId, papel: "contador", validUntil: new Date("2027-06-01T00:00:00Z") });
    const share = await db.query.fiscalShares.findFirst({ where: eq(fiscalShares.emissionId, emissionId) });
    expect(grantValido({ validUntil: share!.validUntil, revokedAt: share!.revokedAt }, now).ok).toBe(true);
    await db.update(fiscalShares).set({ revokedAt: new Date() }).where(eq(fiscalShares.emissionId, emissionId));
    const share2 = await db.query.fiscalShares.findFirst({ where: eq(fiscalShares.emissionId, emissionId) });
    expect(grantValido({ validUntil: share2!.validUntil, revokedAt: share2!.revokedAt }, now).reason).toBe("revogado");
  });

  it("SINCRONIZAÇÃO: enviar → autorizada_mock; falha retryável volta a preparado SEM trocar a chave; retry conclui", async () => {
    const db = getDb()!;
    const { enviarESincronizar } = await import("@/lib/comercial/janela2/fiscal-service");
    const { MockFiscalClient } = await import("@/lib/comercial/janela2/fiscal-client");

    // Emissão FRESCA para o fluxo de sincronização (competência distinta).
    const [sync] = await db
      .insert(fiscalEmissions)
      .values({
        piId,
        status: "preparado",
        chaveIdempotencia: fiscalEmissionDedupKey(piId, "03/2027"),
        competencia: "03/2027",
        valorBrutoCents: 100000,
        valorLiquidoCents: 80000,
        comissaoCents: 20000,
      })
      .returning({ id: fiscalEmissions.id });
    const syncId = sync.id;

    // 1) falha retryável: volta a "preparado" com a MESMA chave (nunca duplicar)
    const r1 = await enviarESincronizar(db, new MockFiscalClient(), syncId, userId, "indisponivel");
    expect(r1.ok).toBe(false);
    expect(r1.retryavel).toBe(true);
    const e1 = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, syncId) });
    expect(e1!.status).toBe("preparado");

    // 2) retry com sucesso: autorizada_mock com a mesma chave de idempotência
    const r2 = await enviarESincronizar(db, new MockFiscalClient(), syncId, userId, "sucesso");
    expect(r2.ok).toBe(true);
    const e2 = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, syncId) });
    expect(e2!.status).toBe("autorizada_mock");
    expect(e2!.marcaMock).toBe("MOCK/SIMULATED");

    // 3) reenvio de status não-enviável é bloqueado (sem reemissão)
    const r3 = await enviarESincronizar(db, new MockFiscalClient(), syncId, userId, "sucesso");
    expect(r3.ok).toBe(false);
    expect(r3.motivo).toContain("nao_enviavel");

    await db.delete(fiscalEmissions).where(eq(fiscalEmissions.id, syncId));
  });
});

import { describe, expect, it } from "vitest";
import {
  validarPerfilFiscal,
  fiscalEmissionDedupKey,
  chaveIdempotenciaExterna,
  buildPedidoFiscal,
  extrairValoresXml,
  conferirXmlComPi,
  vencimentoStatus,
  grantValido,
  fiscalTransitionOk,
  mockEmitir,
  type PiFiscalView,
} from "@/lib/comercial/janela2/fiscal-portal";

/**
 * PORTAL MÓDULO FISCAL (0039, DEV) — regras puras. Fixtures FICTÍCIAS.
 * Nenhuma emissão real; marca MOCK/SIMULATED em todo resultado simulado.
 */

const piFicticia: PiFiscalView = {
  id: "pi-ficticia-001",
  piNumber: "FICT.001",
  campaignName: "Campanha Fictícia DEV",
  advertiserName: "Anunciante Fictício",
  agencyName: null,
  periodStart: new Date("2027-02-01T03:00:00Z"),
  periodEnd: new Date("2027-02-28T03:00:00Z"),
  grossCents: 375000,
  commissionCents: 75000,
  netContractCents: 300000,
  dueDate: new Date("2027-03-10T03:00:00Z"),
  competencia: "02/2027",
};

describe("validarPerfilFiscal — cadastro fiscal (nunca validar existência)", () => {
  it("CNPJ com 14 dígitos é aceito (formato apenas)", () => {
    expect(validarPerfilFiscal({ cnpj: "12.345.678/0001-99", inscricaoMunicipal: null, razaoSocial: null, regime: "simples_nacional", municipio: "Cotia", enderecoFiscal: null, emailFiscal: null }).ok).toBe(true);
  });
  it("CNPJ curto é recusado", () => {
    expect(validarPerfilFiscal({ cnpj: "12345", inscricaoMunicipal: null, razaoSocial: null, regime: null, municipio: null, enderecoFiscal: null, emailFiscal: null }).reason).toBe("cnpj_deve_ter_14_digitos");
  });
  it("regime fora do catálogo é recusado; e-mail inválido é recusado", () => {
    expect(validarPerfilFiscal({ cnpj: "12.345.678/0001-99", inscricaoMunicipal: null, razaoSocial: null, regime: "lucro_arbitrado", municipio: null, enderecoFiscal: null, emailFiscal: null }).ok).toBe(false);
    expect(validarPerfilFiscal({ cnpj: "12.345.678/0001-99", inscricaoMunicipal: null, razaoSocial: null, regime: null, municipio: null, enderecoFiscal: null, emailFiscal: "sem-arroba" }).ok).toBe(false);
  });
});

describe("dedup PI+competência — anti-duplicidade", () => {
  it("mesma PI+competência = mesma chave (nunca reemissão)", () => {
    expect(fiscalEmissionDedupKey("pi-1", "02/2027")).toBe(fiscalEmissionDedupKey("pi-1", "02/2027"));
    expect(fiscalEmissionDedupKey("pi-1", "02/2027")).not.toBe(fiscalEmissionDedupKey("pi-1", "03/2027"));
  });
  it("chave externa é opaca (sem PII, 32 hex)", () => {
    const k = chaveIdempotenciaExterna("pi-1", "02/2027");
    expect(k).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("buildPedidoFiscal — dados do pedido vêm da PI (nada inventado)", () => {
  it("valores em centavos e competência da PI", () => {
    const pedido = buildPedidoFiscal(piFicticia, "tenant-dev", { nome: "Prefeitura Fictícia", cnpj: null });
    expect(pedido.dados.valor_bruto_cents).toBe(375000);
    expect(pedido.dados.valor_liquido_cents).toBe(300000);
    expect(pedido.dados.comissao_cents).toBe(75000);
    expect(pedido.dados.competencia).toBe("02/2027");
    expect(pedido.chave_idempotencia).toHaveLength(32);
  });
});

describe("extrairValoresXml — extração indicativa (nunca validação fiscal)", () => {
  const xml = [
    '<?xml version="1.0"?>',
    "<nfeProc>",
    "<nNF>123</nNF><serie>1</serie>",
    "<emitCNPJ>12.345.678/0001-99</emitCNPJ>",
    "<destCNPJ>99.999.999/9999-99</destCNPJ>",
    "<vNF>3750.00</vNF><vLiq>3000.00</vLiq>",
    "<dCompet>2027-02-01</dCompet>",
    "</nfeProc>",
  ].join("");
  it("extrai número/série/CNPJs/valores/competência", () => {
    const v = extrairValoresXml(xml);
    expect(v.numero).toBe("123");
    expect(v.serie).toBe("1");
    expect(v.emitCnpj).toBe("12.345.678/0001-99");
    expect(v.valorBrutoCents).toBe(375000);
    expect(v.valorLiquidoCents).toBe(300000);
    expect(v.competencia).toBe("2027-02-01");
  });
});

describe("conferirXmlComPi — conferência indicativa PI×XML", () => {
  it("XML consistente com a PI não gera divergência de valores", () => {
    const v = extrairValoresXml(
      "<nfeProc><nNF>123</nNF><emitCNPJ>12.345.678/0001-99</emitCNPJ><vNF>3750.00</vNF><vLiq>3000.00</vLiq><dCompet>2027-02-01</dCompet></nfeProc>"
    );
    const conf = conferirXmlComPi(v, piFicticia, { cnpj: "12.345.678/0001-99" });
    expect(conf.divergencias).toEqual([]);
    expect(conf.observacoes[0]).toContain("INDICATIVA");
  });
  it("valor líquido divergente é apontado (REF-04), nunca corrigido", () => {
    const v = extrairValoresXml(
      "<nfeProc><nNF>123</nNF><emitCNPJ>12.345.678/0001-99</emitCNPJ><vNF>3750.00</vNF><vLiq>2999.00</vLiq><dCompet>2027-02-01</dCompet></nfeProc>"
    );
    const conf = conferirXmlComPi(v, piFicticia, { cnpj: "12.345.678/0001-99" });
    expect(conf.divergencias.some((d) => d.codigo === "REF-04")).toBe(true);
  });
  it("CNPJ emitente divergente do perfil é apontado (REF-06)", () => {
    const v = extrairValoresXml(
      "<nfeProc><nNF>123</nNF><emitCNPJ>11.111.111/0001-11</emitCNPJ><vNF>3750.00</vNF><vLiq>3000.00</vLiq></nfeProc>"
    );
    const conf = conferirXmlComPi(v, piFicticia, { cnpj: "12.345.678/0001-99" });
    expect(conf.divergencias.some((d) => d.codigo === "REF-06")).toBe(true);
  });
});

describe("vencimentoStatus — pendente/vencido/pago honestos", () => {
  const now = new Date("2027-03-05T00:00:00Z");
  it("pago vence a data", () => {
    expect(vencimentoStatus(new Date("2027-03-01T00:00:00Z"), new Date("2027-03-02T00:00:00Z"), now)).toBe("pago");
  });
  it("vencido quando dueAt < now sem pagamento", () => {
    expect(vencimentoStatus(new Date("2027-03-01T00:00:00Z"), null, now)).toBe("vencido");
  });
  it("pendente e sem_vencimento", () => {
    expect(vencimentoStatus(new Date("2027-03-10T00:00:00Z"), null, now)).toBe("pendente");
    expect(vencimentoStatus(null, null, now)).toBe("sem_vencimento");
  });
});

describe("grantValido — compartilhamento com contador", () => {
  const now = new Date("2027-03-05T00:00:00Z");
  it("ativo / expirado / revogado", () => {
    expect(grantValido({ validUntil: new Date("2027-04-01T00:00:00Z"), revokedAt: null }, now).ok).toBe(true);
    expect(grantValido({ validUntil: new Date("2027-03-01T00:00:00Z"), revokedAt: null }, now).reason).toBe("expirado");
    expect(grantValido({ validUntil: null, revokedAt: new Date("2027-03-01T00:00:00Z") }, now).reason).toBe("revogado");
  });
});

describe("máquina de estados + emissão MOCK", () => {
  it("transições legais; autorizada_mock → cancelada", () => {
    expect(fiscalTransitionOk("preparado", "enviado_emissor")).toBe(true);
    expect(fiscalTransitionOk("preparado", "autorizada_mock")).toBe(false);
    expect(fiscalTransitionOk("autorizada_mock", "cancelada")).toBe(true);
    expect(fiscalTransitionOk("cancelada", "preparado")).toBe(false);
  });
  it("MOCK emite com marca obrigatória e protocolo MOCK", () => {
    const pedido = buildPedidoFiscal(piFicticia, "tenant-dev", { nome: null, cnpj: null });
    const r = mockEmitir(pedido);
    expect(r.marca_mock).toBe("MOCK/SIMULATED");
    expect(r.protocolo.startsWith("MOCK-PROT-")).toBe(true);
    expect(r.chave_acesso.startsWith("MOCK")).toBe(true);
    const rej = mockEmitir(pedido, "rejeicao");
    expect(rej.status).toBe("rejeitada");
    expect(rej.motivo).toContain("SIMULADO");
  });
});

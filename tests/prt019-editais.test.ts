import { describe, expect, it } from "vitest";
import { classifyNature } from "@/lib/editorial/classify-nature";
import { canAutoHighlight } from "@/lib/editorial/destaque";

/**
 * PRT 019 · MÓDULO C — curadoria editorial.
 * Casos reais: os TRÊS editais que ocuparam a manchete/destaque da
 * produção em 15/11/2026 (títulos verbatim capturados do ar) + o gate
 * de destaque automático/Conexão Agora.
 */

describe("PRT 019 — editais reais da produção (títulos verbatim)", () => {
  it("Edital 07/2026 SCFV → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Edital de Chamamento Público nº 07/2026 – Serviço de Convivência e Fortalecimento de Vínculos – SCFV",
      content:
        "A Prefeitura de Cotia torna público o chamamento para seleção de entidades. Objeto: execução do Serviço de Convivência e Fortalecimento de Vínculos. O edital completo está disponível no anexo I.",
      sourceName: "Prefeitura de Cotia",
      url: "https://cotia.sp.gov.br/editais/chamamento-07-2026",
    });
    expect(r.nature).toBe("publicacao_administrativa");
    expect(r.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("Edital 08/2026 SINPcD → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Edital de Chamamento Público nº 08/2026 – SINPcD",
      content:
        "Torna público o chamamento público para seleção de entidades no âmbito do SINPcD. Processo nº 456/2026. Dotação orçamentária própria. Anexo I disponível no portal.",
      sourceName: "Prefeitura de Cotia",
      url: "https://cotia.sp.gov.br/editais/chamamento-08-2026",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("Edital 09/2026 Casa de Passagem (typo 'Chamento' preservado) → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Edital de Chamento Público nº09/2026 – Serviço de Casa de Passagem para Adultos",
      content:
        "A Prefeitura faz saber que está aberto o chamamento para gestão do serviço de Casa de Passagem. Objeto: acolhimento de adultos em situação de rua. Data da sessão: conforme edital. Anexo I e II disponíveis.",
      sourceName: "Prefeitura de Cotia",
      url: "https://cotia.sp.gov.br/editais/chamamento-09-2026",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("matéria legítima QUE REPORTA um edital → NÃO é bloqueada", () => {
    const r = classifyNature({
      title: "Prefeitura de Cotia lança edital para Casa de Passagem e amplia acolhimento",
      content:
        "A Prefeitura anunciou nesta terça o lançamento do edital de chamamento para a Casa de Passagem. Segundo o secretário, o serviço vai ampliar o acolhimento de adultos. A expectativa é atender 60 pessoas por mês.",
      sourceName: "Prefeitura de Cotia",
      url: "https://cotia.sp.gov.br/noticias/casa-de-passagem",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });
});

describe("PRT 019 — gate de destaque automático (canAutoHighlight)", () => {
  it("notícia jornalística é elegível", () => {
    expect(canAutoHighlight("noticia_jornalistica")).toBe(true);
  });

  it("publicação administrativa NUNCA é elegível", () => {
    expect(canAutoHighlight("publicacao_administrativa")).toBe(false);
  });

  it("oportunidade e revisão editorial NUNCA são elegíveis", () => {
    expect(canAutoHighlight("oportunidade")).toBe(false);
    expect(canAutoHighlight("revisao_editorial")).toBe(false);
  });

  it("natureza NULL (histórica) não recebe destaque automático novo", () => {
    expect(canAutoHighlight(null)).toBe(false);
    expect(canAutoHighlight(undefined)).toBe(false);
  });
});

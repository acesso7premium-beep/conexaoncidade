/**
 * NETWORK — testes unitários de privacidade dos miniportais (PRT 004 §10).
 * REGRA INEGOCIÁVEL: nome pessoal jamais na identidade pública.
 */
import { describe, expect, it } from "vitest";
import {
  assertNoPersonalData,
  containsPersonalData,
  generatePublicSlug,
  PrivacyViolationError,
  publicSiteView,
} from "@/lib/network/privacy";

describe("Privacidade — identidade pública de miniportal", () => {
  const pessoa = { name: "Maria da Silva Santos", email: "maria.silva@exemplo.test" };

  it("slugs públicos são aleatórios e nunca derivados de dados pessoais", () => {
    const a = generatePublicSlug();
    const b = generatePublicSlug();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[a-z0-9]{10}$/);
    // Nenhum token do nome aparece em nenhum slug gerado (100 gerações):
    for (let i = 0; i < 100; i++) {
      const s = generatePublicSlug();
      expect(s).not.toContain("maria");
      expect(s).not.toContain("silva");
    }
  });

  it("detecta nome pessoal em qualquer campo da identidade", () => {
    const hits = containsPersonalData(
      { brand: "Notícias da Maria da Silva", slogan: "sintético" },
      pessoa
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toContain("nome pessoal");
  });

  it("detecta e-mail e prefixo de e-mail", () => {
    expect(containsPersonalData({ contato: "maria.silva@exemplo.test" }, pessoa).length).toBeGreaterThan(0);
    expect(containsPersonalData({ brand: "maria.silva notícias" }, pessoa).length).toBeGreaterThan(0);
  });

  it("detecta CPF e telefone", () => {
    expect(containsPersonalData({ descricao: "CPF 123.456.789-09" }).length).toBeGreaterThan(0);
    expect(containsPersonalData({ descricao: "Fale comigo (11) 98765-4321" }).length).toBeGreaterThan(0);
  });

  it("rejeita chaves proibidas (nome/email/cpf/telefone/endereco)", () => {
    const hits = containsPersonalData({
      nome: "Maria da Silva",
      email: "x@y.com",
      cpf: "12345678909",
      telefone: "11987654321",
      endereco: "Rua X",
    });
    expect(hits.length).toBeGreaterThanOrEqual(5);
  });

  it("assertNoPersonalData lança PrivacyViolationError com a lista", () => {
    expect(() =>
      assertNoPersonalData({ brand: "Radar da Maria" }, pessoa)
    ).toThrow(PrivacyViolationError);
    expect(() =>
      assertNoPersonalData({ brand: "Radar do Amanhã", slogan: "teste" }, pessoa)
    ).not.toThrow();
  });

  it("identidade editorial limpa passa sem violação", () => {
    expect(
      containsPersonalData(
        {
          brand: "Radar Regional",
          slogan: "A notícia da sua cidade",
          palette: { primary: "#0E7490" },
          categories: ["cidades"],
        },
        pessoa
      )
    ).toEqual([]);
  });

  it("visão pública de site NUNCA expõe titularidade ou vínculos internos — §10", () => {
    const view = publicSiteView({
      id: "uuid-interno",
      slug: "radar-do-amanha",
      kind: "miniportal",
      name: "Radar do Amanhã (LAB)",
      status: "rascunho",
      publicIdentity: { brand: "Radar do Amanhã" },
    });
    expect(view).toEqual({
      slug: "radar-do-amanha",
      kind: "miniportal",
      name: "Radar do Amanhã (LAB)",
      status: "rascunho",
      publicIdentity: { brand: "Radar do Amanhã" },
    });
    expect(JSON.stringify(view)).not.toContain("uuid-interno");
    expect(JSON.stringify(view)).not.toContain("owner");
    expect(JSON.stringify(view)).not.toContain("tenant");
  });
});

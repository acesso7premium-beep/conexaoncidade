import { describe, expect, it } from "vitest";
import {
  cifrarConfig,
  decifrarConfig,
  validarParametrosContador,
  isFiscalConfigKey,
  FISCAL_SENSITIVE_KEYS,
} from "@/lib/comercial/janela2/fiscal-crypto";

/**
 * PORTAL MÓDULO FISCAL — COFRE DE CONFIGURAÇÃO (0040, DEV).
 * AES-256-GCM real do node:crypto; fixtures fictícias; nenhum segredo.
 */

const devEnv = { NODE_ENV: "development" } as Record<string, string | undefined>;
const prodEnv = { NODE_ENV: "production" } as Record<string, string | undefined>;

describe("cifrar/decifrar — roundtrip e integridade", () => {
  it("roundtrip dev (chave de desenvolvimento explícita)", () => {
    const c = cifrarConfig("12.345.678/0001-99", devEnv);
    expect(c.valor).not.toContain("12.345.678");
    expect(decifrarConfig(c.valor, devEnv)).toBe("12.345.678/0001-99");
  });
  it("adulteração do cifrado → null (nunca retornar lixo)", () => {
    const c = cifrarConfig("segredo-ficticio", devEnv);
    const raw = Buffer.from(c.valor, "base64");
    raw[0] ^= 0xff;
    expect(decifrarConfig(raw.toString("base64"), devEnv)).toBeNull();
  });
  it("produção SEM FISCAL_SECRET → fail closed (não grava sensível)", () => {
    expect(() => cifrarConfig("x", prodEnv)).toThrow(/FISCAL_SECRET/);
  });
  it("chave inválida (tamanho errado) → fail closed", () => {
    const env = { FISCAL_SECRET: Buffer.from("curta").toString("base64") } as Record<string, string | undefined>;
    expect(() => cifrarConfig("x", env)).toThrow(/FISCAL_SECRET/);
  });
});

describe("chaves de configuração e sensibilidade", () => {
  it("catálogo fechado (nunca aceitar chave arbitrária)", () => {
    expect(isFiscalConfigKey("emitente_cnpj")).toBe(true);
    expect(isFiscalConfigKey("../../etc/passwd")).toBe(false);
  });
  it("CNPJ/IM/certificado/parâmetros são sensíveis; regime/município são públicos", () => {
    expect(FISCAL_SENSITIVE_KEYS.has("emitente_cnpj")).toBe(true);
    expect(FISCAL_SENSITIVE_KEYS.has("certificado_serial")).toBe(true);
    expect(FISCAL_SENSITIVE_KEYS.has("parametros_contador")).toBe(true);
    expect(FISCAL_SENSITIVE_KEYS.has("emitente_regime")).toBe(false);
  });
});

describe("validarParametrosContador — forma antes de aceitar", () => {
  it("aceita JSON com código de serviço de 4 dígitos e alíquota", () => {
    expect(
      validarParametrosContador('{"codigo_servico":"1706","aliquota_iss":"3.00","validado_em":"2027-01-02","validado_por":"contador"}').ok
    ).toBe(true);
  });
  it("recusa código fora do formato e JSON inválido", () => {
    expect(validarParametrosContador('{"codigo_servico":"17"}').ok).toBe(false);
    expect(validarParametrosContador("não-json").ok).toBe(false);
  });
});

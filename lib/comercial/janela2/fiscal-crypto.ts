/**
 * PORTAL MÓDULO FISCAL — CIFRAGEM DO COFRE DE CONFIGURAÇÃO (0040, DEV).
 * AES-256-GCM (biblioteca madura do node:crypto — nunca algoritmo
 * próprio). Chave: env FISCAL_SECRET (base64, 32 bytes) — em DEV sem a
 * variável, usa chave de desenvolvimento EXPLÍCITA (avisada); em
 * produção a ausência da chave faz FALHAR FECHADO (nenhum valor
 * sensível é gravado sem chave real). Nunca logar segredo/valor.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const DEV_KEY_B64 = Buffer.from("fiscal-dev-0123456789abcdef-2027").toString("base64"); // exatamente 32 bytes

function chaveAes(env: Record<string, string | undefined>): Buffer | null {
  const b64 = env.FISCAL_SECRET ?? null;
  if (!b64) {
    if (env.NODE_ENV === "production") return null; // fail closed
    return Buffer.from(DEV_KEY_B64, "base64");
  }
  const key = Buffer.from(b64, "base64");
  if (key.length !== 32) return null;
  return key;
}

export interface Cifrado {
  valor: string; // base64(iv | tag | cipher)
}

export function cifrarConfig(plain: string, env: Record<string, string | undefined> = process.env): Cifrado {
  const key = chaveAes(env);
  if (!key) throw new Error("FISCAL_SECRET ausente/inválido — gravação de valor sensível recusada (fail closed).");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { valor: Buffer.concat([iv, tag, encrypted]).toString("base64") };
}

export function decifrarConfig(cifrado: string, env: Record<string, string | undefined> = process.env): string | null {
  const key = chaveAes(env);
  if (!key) return null;
  try {
    const raw = Buffer.from(cifrado, "base64");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null; // adulteração ou chave errada → nunca retornar lixo
  }
}

/** Chaves de configuração reconhecidas (nunca aceitar chave arbitrária). */
export const FISCAL_CONFIG_KEYS = [
  "emitente_cnpj",
  "emitente_im",
  "emitente_municipio",
  "emitente_regime",
  "emitente_razao_social",
  "certificado_alias",
  "certificado_serial",
  "credenciamento_ambiente",
  "credenciamento_status",
  "parametros_contador",
] as const;

export type FiscalConfigKey = (typeof FISCAL_CONFIG_KEYS)[number];

export function isFiscalConfigKey(v: string): v is FiscalConfigKey {
  return (FISCAL_CONFIG_KEYS as readonly string[]).includes(v);
}

/** Chaves que exigem cifragem (as demais podem ser públicas, ex. regime). */
export const FISCAL_SENSITIVE_KEYS: ReadonlySet<FiscalConfigKey> = new Set([
  "emitente_cnpj",
  "emitente_im",
  "emitente_razao_social",
  "certificado_alias",
  "certificado_serial",
  "parametros_contador",
]);

/** Validação dos parâmetros do contador (nada é aceito sem forma). */
export function validarParametrosContador(json: string): { ok: boolean; reason: string } {
  try {
    const p = JSON.parse(json) as Record<string, unknown>;
    const codigo = typeof p.codigo_servico === "string" && /^\d{4}$/.test(p.codigo_servico);
    const aliquota = typeof p.aliquota_iss === "string" && /^\d{1,2}(\.\d{1,2})?$/.test(p.aliquota_iss);
    if (!codigo) return { ok: false, reason: "codigo_servico deve ter 4 dígitos" };
    if (!aliquota) return { ok: false, reason: "aliquota_iss inválida (ex.: 3.00)" };
    return { ok: true, reason: "valido" };
  } catch {
    return { ok: false, reason: "JSON inválido" };
  }
}

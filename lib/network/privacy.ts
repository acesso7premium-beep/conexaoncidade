/**
 * NETWORK — Privacidade dos miniportais (PRT 004 · §10 — INEGOCIÁVEL).
 *
 * O miniportal de notícias JAMAIS utiliza nome pessoal do usuário em
 * identidade pública, domínio, subdomínio ou URL. Identificadores
 * públicos são aleatórios (nunca derivados de dados pessoais) e a
 * titularidade é vinculada PRIVADAMENTE ao Conexão ID.
 *
 * Privacidade ≠ ausência de responsabilização legal: identificações
 * legalmente exigidas e responsabilidade editorial são preservadas nos
 * registros internos.
 */

import { randomBytes } from "node:crypto";

/** Campos que JAMAIS entram em identidade pública de ativo. */
const FORBIDDEN_KEYS = new Set([
  "nome",
  "name",
  "nome_pessoal",
  "personal_name",
  "cpf",
  "email",
  "e_mail",
  "phone",
  "telefone",
  "whatsapp",
  "endereco",
  "address",
  "data_nascimento",
  "birth_date",
  "user_id",
  "owner_user_id",
  "conexao_id",
]);

/**
 * Tokens genéricos que NÃO identificam uma pessoa quando isolados
 * (falsos positivos em conteúdo editorial). O nome completo contíguo
 * SEMPRE é detectado, independentemente dos tokens.
 */
const GENERIC_TOKEN_STOPLIST = new Set([
  "sintetico",
  "sintetica",
  "sinteticos",
  "sinteticas",
  "participante",
  "participantes",
  "usuario",
  "usuaria",
  "teste",
  "testes",
  "dados",
  "exemplo",
  "lab",
  "homologacao",
]);

/** Gera slug público aleatório (sem derivação de dados pessoais). */
export function generatePublicSlug(length = 10): string {
  // Alfabeto sem caracteres ambíguos (0/O, 1/l/I) — legível e único.
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

/**
 * Verifica se um valor de identidade pública contém dados pessoais
 * (nome, e-mail, telefone, CPF) — varre recursivamente objetos/listas.
 */
export function containsPersonalData(value: unknown, person?: { name?: string | null; email?: string | null }): string[] {
  const hits: string[] = [];
  const fullName = person?.name?.toLowerCase().trim() ?? "";
  const personTokens = fullName
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !GENERIC_TOKEN_STOPLIST.has(t)) ?? [];
  const emailLocal = person?.email?.toLowerCase().split("@")[0] ?? "";

  const walk = (v: unknown, path: string): void => {
    if (typeof v === "string") {
      const low = v.toLowerCase();
      if (fullName.length >= 6 && low.includes(fullName)) {
        hits.push(`${path}: nome completo`);
        return;
      }
      if (personTokens.some((t) => low.includes(t))) hits.push(`${path}: nome pessoal`);
      if (person?.email && low.includes(person.email.toLowerCase())) hits.push(`${path}: e-mail pessoal`);
      if (emailLocal.length >= 3 && low.includes(emailLocal)) hits.push(`${path}: prefixo de e-mail`);
      if (/(^|\s)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(\s|$)/.test(v)) hits.push(`${path}: padrão de CPF`);
      if (/\(\d{2}\)\s?\d{4,5}-?\d{4}/.test(v)) hits.push(`${path}: padrão de telefone`);
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    if (v && typeof v === "object") {
      for (const [k, item] of Object.entries(v as Record<string, unknown>)) {
        if (FORBIDDEN_KEYS.has(k) && item != null && item !== "") {
          hits.push(`${path}.${k}: chave proibida`);
        }
        walk(item, `${path}.${k}`);
      }
    }
  };

  walk(value, "identidade");
  return hits;
}

/**
 * Valida a identidade pública de um site/marca antes da criação:
 * lança erro com a lista de vazamentos encontrados.
 */
export function assertNoPersonalData(
  publicIdentity: Record<string, unknown>,
  person?: { name?: string | null; email?: string | null }
): void {
  const hits = containsPersonalData(publicIdentity, person);
  if (hits.length > 0) {
    throw new PrivacyViolationError(hits);
  }
}

export class PrivacyViolationError extends Error {
  constructor(public readonly hits: string[]) {
    super(
      `Identidade pública contém dados pessoais: ${hits.join("; ")}. ` +
        `Miniportais exigem marca editorial independente (PRT 004 §10).`
    );
    this.name = "PrivacyViolationError";
  }
}

/**
 * Visão pública de um site — expõe APENAS identidade editorial.
 * Nunca inclui ownerUserId, tenantId interno ou vínculos entre ativos
 * do mesmo titular (regra §10: não expor relações entre sites).
 */
export function publicSiteView(site: {
  id: string;
  slug: string;
  kind: string;
  name: string;
  status: string;
  publicIdentity: Record<string, unknown>;
}): Record<string, unknown> {
  return {
    slug: site.slug,
    kind: site.kind,
    name: site.name,
    status: site.status,
    publicIdentity: site.publicIdentity,
  };
}

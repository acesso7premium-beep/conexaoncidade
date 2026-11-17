/**
 * FASE D — REDIRECIONAMENTO SEGURO (next/returnTo) — contrato canônico.
 * Um único mecanismo para login/retorno (reutilizável pelo HUB depois).
 * Validado APÓS canonicalização; nada de confiar em startsWith("/").
 */

/**
 * Origens autorizadas para retorno pós-autenticação (allowlist explícita).
 * PRT 023 Gate B2: portal.conexaonacidade.com.br passa a ser o canônico das
 * notícias — incluído para retornos `next` absolutos; o apex permanece
 * enquanto durar a migração (gateway + URLs legadas).
 */
export const ALLOWED_RETURN_ORIGINS = [
  "https://conexaonacidade.com.br",
  "https://portal.conexaonacidade.com.br",
  "https://id.conexaonacidade.com.br",
] as const;

/** Caminhos internos padrão permitidos quando o destino for relativo. */
export const DEFAULT_RETURN_PATH = "/minha-conexao";

function hasControlOrWhitespace(value: string): boolean {
  // CRLF, tabs e demais controles — rejeitados antes de qualquer parse
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u001f\u007f]/.test(value);
}

function hasUserInfo(value: string): boolean {
  // http://usuario@host/... — bypass clássico de allowlist por prefixo
  return /^https?:\/\/[^/]*@/.test(value);
}

export interface SafeRedirectResult {
  ok: boolean;
  /** Destino canonicalizado (interno e autorizado) ou null. */
  target: string | null;
  reason?: string;
}

/**
 * Valida e canonicaliza um next/returnTo.
 * Regras (D3): rejeita javascript:, data:, //, backslash, CRLF,
 * controles, userinfo/@, credenciais em URL, esquemas não-http(s),
 * dupla codificação e normalização ambígua.
 */
export function sanitizeReturnTo(raw: unknown): SafeRedirectResult {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) {
    return { ok: false, target: null, reason: "EMPTY_OR_TOO_LONG" };
  }

  // 1) CRLF/controles — rejeição imediata
  if (hasControlOrWhitespace(raw)) {
    return { ok: false, target: null, reason: "CONTROL_CHARS" };
  }

  // 2) userinfo/@ antes do host
  if (hasUserInfo(raw)) {
    return { ok: false, target: null, reason: "USERINFO" };
  }

  // 3) backslash — nunca um separador válido de URL
  if (raw.includes("\\")) {
    return { ok: false, target: null, reason: "BACKSLASH" };
  }

  // 4) dupla codificação — decodifica UMA vez e verifica resíduos
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return { ok: false, target: null, reason: "MALFORMED_ENCODING" };
  }
  if (/%[0-9a-fA-F]{2}/.test(decoded) && /%25[0-9a-fA-F]{2}/i.test(raw)) {
    // resíduo de dupla codificação explícita (%25XX)
    return { ok: false, target: null, reason: "DOUBLE_ENCODING" };
  }
  // revalida o decodificado contra truques que renascem após o decode
  if (hasControlOrWhitespace(decoded) || decoded.includes("\\")) {
    return { ok: false, target: null, reason: "ENCODED_DANGEROUS_CHARS" };
  }

  const value = decoded.trim();

  // 5) relativo interno (caminho) — permitido apenas "/..." limpo
  if (value.startsWith("/")) {
    if (value.startsWith("//")) {
      return { ok: false, target: null, reason: "PROTOCOL_RELATIVE" };
    }
    if (value.startsWith("/\\")) {
      return { ok: false, target: null, reason: "BACKSLASH_PATH" };
    }
    // evita /javascript:... e similares via parse posterior
    const path = value.split("?")[0].split("#")[0];
    if (path.includes(":")) {
      return { ok: false, target: null, reason: "SCHEME_IN_PATH" };
    }
    return { ok: true, target: value };
  }

  // 6) absoluto — precisa ser http(s) de origem autorizada
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, target: null, reason: "INVALID_URL" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, target: null, reason: "UNSAFE_SCHEME:" + parsed.protocol };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, target: null, reason: "CREDENTIALS_IN_URL" };
  }
  const origin = parsed.origin;
  if (!(ALLOWED_RETURN_ORIGINS as readonly string[]).includes(origin)) {
    return { ok: false, target: null, reason: "ORIGIN_NOT_ALLOWED" };
  }
  return { ok: true, target: value };
}

/** Resolve o destino final: next válido OU o caminho interno padrão. */
export function resolveReturnTo(raw: unknown): string {
  const result = sanitizeReturnTo(raw);
  if (result.ok && result.target) return result.target;
  return DEFAULT_RETURN_PATH;
}

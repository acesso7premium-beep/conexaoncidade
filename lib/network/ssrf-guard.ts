/**
 * NETWORK — Guarda SSRF (§37): validação de URLs externas.
 *
 * Para importação de feeds/integrações: bloqueia endereços internos,
 * loopback, link-local e serviços de metadados (169.254.169.254),
 * inclusive via redirecionamentos (revalida o destino final).
 */
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
]);

/** Hosts/faixas bloqueados por padrão (loopback, link-local, metadados, privados). */
export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTS.has(host)) return true;
  if (host === "169.254.169.254") return true; // metadata (AWS/GCP/Azure)
  if (host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host.endsWith(".localhost")) return true;
  const family = isIP(host);
  if (family === 4) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10) return true; // 10/8
    if (a === 127) return true; // loopback
    if (a === 0) return true;
    if (a === 169 && b === 254) return true; // link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
    if (a === 192 && b === 168) return true; // 192.168/16
    if (a >= 224) return true; // multicast/reservado
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  }
  if (family === 6) {
    const v6 = host.split(":").join("");
    if (v6.startsWith("fc") || v6.startsWith("fd")) return true; // ULA
    if (v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb")) return true; // link-local
    if (host === "::1") return true;
  }
  return false;
}

export class SsrfBlockedError extends Error {
  constructor(public readonly reason: string) {
    super(`URL bloqueada por segurança: ${reason}`);
    this.name = "SsrfBlockedError";
  }
}

/**
 * Valida uma URL externa para uso em importações/integrações.
 * - Somente http/https.
 * - Host público (sem loopback/link-local/privado/metadados).
 * - Sem credenciais embutidas na URL.
 * Retorna a URL normalizada.
 */
export function validateExternalUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfBlockedError("URL inválida");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new SsrfBlockedError(`protocolo ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new SsrfBlockedError("URL com credenciais embutidas");
  }
  if (isBlockedHost(url.hostname)) {
    throw new SsrfBlockedError(`host ${url.hostname} é interno/privado`);
  }
  return url;
}

/**
 * Busca com proteção SSRF e redirecionamentos revalidados.
 * `redirect` é desativado propositalmente: o chamador decide se segue
 * o Location revalidando-o com validateExternalUrl (anti-bypass).
 */
export async function safeFetchExternal(
  raw: string,
  fetchFn: typeof fetch = fetch,
  init?: RequestInit
): Promise<Response> {
  const url = validateExternalUrl(raw);
  const res = await fetchFn(url.toString(), {
    ...init,
    redirect: "manual",
  });
  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get("location");
    if (!location) throw new SsrfBlockedError("redirecionamento sem destino");
    // Revalida o destino do redirecionamento (anti-bypass de SSRF).
    const next = validateExternalUrl(new URL(location, url).toString());
    if (next.hostname === url.hostname) {
      return fetchFn(next.toString(), { ...init, redirect: "manual" });
    }
    throw new SsrfBlockedError(
      `redirecionamento para host diferente (${next.hostname}) não seguido automaticamente`
    );
  }
  return res;
}

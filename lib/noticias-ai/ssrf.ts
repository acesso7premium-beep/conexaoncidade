import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

/**
 * PROTEÇÃO SSRF (seção 63) — URLs externas são entrada NÃO CONFIÁVEL.
 * Antes de qualquer fetch, valida protocolo e resolve o DNS para
 * bloquear endereços privados, loopback, link-local e metadados de nuvem.
 */

const BLOCKED_RANGES = [
  { min: 0x0a000000, max: 0x0affffff, label: "10.0.0.0/8" },
  { min: 0x7f000000, max: 0x7fffffff, label: "127.0.0.0/8" },
  { min: 0xa9fe0000, max: 0xa9feffff, label: "169.254.0.0/16" },
  { min: 0xac100000, max: 0xac1fffff, label: "172.16.0.0/12" },
  { min: 0xc0a80000, max: 0xc0a8ffff, label: "192.168.0.0/16" },
  { min: 0x64400000, max: 0x647fffff, label: "100.64.0.0/10" },
  { min: 0, max: 0, label: "0.0.0.0" },
];

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number.parseInt(octet, 10), 0) >>> 0;
}

export function isBlockedIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const value = ipv4ToInt(ip);
    return BLOCKED_RANGES.some((range) => value >= range.min && value <= range.max);
  }
  if (isIP(ip) === 6) {
    const lower = ip.toLowerCase();
    return (
      lower === "::1" ||
      lower === "::" ||
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:192.168.") ||
      lower.startsWith("::ffff:169.254.")
    );
  }
  return true; // IP não reconhecido — bloqueia por segurança
}

/** Normaliza e valida a URL antes do fetch. Lança erro descritivo. */
export async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL inválida.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Somente URLs http/https são permitidas.");
  }
  const hostname = url.hostname;

  // IP literal direto
  if (isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error("Destino bloqueado por segurança (SSRF).");
    }
    return url;
  }

  // Resolve DNS e valida TODOS os endereços
  const addresses = await lookup(hostname, { all: true });
  if (addresses.length === 0) {
    throw new Error("Domínio não resolveu.");
  }
  for (const address of addresses) {
    if (isBlockedIp(address.address)) {
      throw new Error("Destino bloqueado por segurança (SSRF).");
    }
  }
  return url;
}

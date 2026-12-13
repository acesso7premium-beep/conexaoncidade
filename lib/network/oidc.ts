/**
 * NETWORK — Validação OIDC/OAuth 2.0 do Conexão ID (PRT 004 · §08).
 *
 * Sem fallback inseguro de autenticação. Quando o provedor real está
 * indisponível no ambiente, usa-se o MockOidcProvider — SEMPRE
 * identificado — e NUNCA se declara homologação real de autenticação
 * externa com base em mocks.
 *
 * Validações implementadas: issuer https, endpoints https, well-known
 * discovery, JWKS (RS256), verificação de assinatura/exp/aud de ID token.
 */

import {
  createPublicKey,
  createSign,
  createVerify,
  generateKeyPairSync,
  timingSafeEqual,
} from "node:crypto";

export interface OidcConfig {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  clientId: string;
  audience?: string;
}

export interface DiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

export class OidcConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Configuração OIDC inválida: ${problems.join("; ")}`);
    this.name = "OidcConfigError";
  }
}

/** Valida a configuração OIDC sem depender de rede. */
export function validateOidcConfig(cfg: Partial<OidcConfig>): OidcConfig {
  const problems: string[] = [];
  const requireHttps = (name: string, value: string | undefined): void => {
    if (!value || !value.startsWith("https://")) {
      problems.push(`${name} deve ser URL https absoluta (recebido: ${value ?? "ausente"})`);
    }
  };
  requireHttps("issuer", cfg.issuer);
  requireHttps("authorizationEndpoint", cfg.authorizationEndpoint);
  requireHttps("tokenEndpoint", cfg.tokenEndpoint);
  requireHttps("jwksUri", cfg.jwksUri);
  if (!cfg.clientId || cfg.clientId.trim().length === 0) {
    problems.push("clientId ausente");
  }
  if (problems.length > 0) throw new OidcConfigError(problems);
  return cfg as OidcConfig;
}

/** Busca o documento de discovery (bem-conhecido) do issuer. */
export async function fetchDiscovery(issuer: string, fetchFn: typeof fetch = fetch): Promise<DiscoveryDocument> {
  const url = `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
  const res = await fetchFn(url, { method: "GET" });
  if (!res.ok) throw new OidcConfigError([`discovery ${url} respondeu HTTP ${res.status}`]);
  const doc = (await res.json()) as DiscoveryDocument;
  if (doc.issuer !== issuer) {
    throw new OidcConfigError([
      `issuer do discovery (${doc.issuer}) difere do configurado (${issuer}) — possível substituição`,
    ]);
  }
  for (const k of ["authorization_endpoint", "token_endpoint", "jwks_uri"] as const) {
    if (!doc[k]?.startsWith("https://")) {
      throw new OidcConfigError([`discovery: ${k} inválido ou não-https`]);
    }
  }
  return doc;
}

interface Jwk {
  kty: string;
  kid?: string;
  n?: string;
  e?: string;
}

function jwkToPem(jwk: Jwk): string {
  if (jwk.kty !== "RSA" || !jwk.n || !jwk.e) {
    throw new OidcConfigError(["JWK não-RSA sem n/e — apenas RS256 é suportado nesta fase"]);
  }
  const key = createPublicKey({
    key: { kty: "RSA", n: jwk.n, e: jwk.e },
    format: "jwk",
  });
  return key.export({ type: "spki", format: "pem" }).toString();
}

export interface VerifyTokenInput {
  token: string;
  jwks: Jwk[];
  issuer: string;
  audience: string;
  nowMs?: number;
}

export interface VerifiedClaims {
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  [key: string]: unknown;
}

/**
 * Verifica um ID token JWT RS256: assinatura (JWKS), issuer, audience
 * (comparação em tempo constante) e expiração. Sem dependências externas.
 */
export function verifyIdToken(input: VerifyTokenInput): VerifiedClaims {
  const [headerB64, payloadB64, signatureB64] = input.token.split(".");
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new OidcConfigError(["token JWT malformado"]);
  }
  let header: { alg: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString()) as never;
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString()) as never;
  } catch {
    throw new OidcConfigError(["header/payload JWT inválidos"]);
  }
  if (header.alg !== "RS256") throw new OidcConfigError([`algoritmo ${header.alg} não suportado (exige RS256)`]);
  const jwk = input.jwks.find((j) => j.kid === header.kid) ?? input.jwks[0];
  if (!jwk) throw new OidcConfigError(["nenhuma JWK para o kid do token"]);
  const pem = jwkToPem(jwk);
  const verify = createVerify("RSA-SHA256");
  verify.update(`${headerB64}.${payloadB64}`);
  const signatureOk = verify.verify(pem, Buffer.from(signatureB64, "base64url"));
  if (!signatureOk) throw new OidcConfigError(["assinatura do token inválida"]);

  const claims = payload as unknown as VerifiedClaims;
  const nowMs = input.nowMs ?? Date.now();
  if (claims.iss !== input.issuer) throw new OidcConfigError(["issuer do token não confere"]);
  const expectedAud = Buffer.from(input.audience);
  const gotAud = Buffer.from(String(claims.aud ?? ""));
  if (expectedAud.length !== gotAud.length || !timingSafeEqual(expectedAud, gotAud)) {
    throw new OidcConfigError(["audience do token não confere"]);
  }
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= nowMs) {
    throw new OidcConfigError(["token expirado ou sem exp"]);
  }
  return claims;
}

/* ── MOCK DE DESENVOLVIMENTO (claramente identificado) ──────────────── */

/**
 * Provedor OIDC MOCK para desenvolvimento/testes locais — NUNCA usado
 * para homologar autenticação externa real (PRT §08). Gera um par RSA
 * efêmero por instância e assina tokens localmente.
 */
export class MockOidcProvider {
  readonly issuer = "https://mock-oidc.conexao-network.local";
  readonly kid = "mock-dev-key";
  private readonly privateKey: string;
  private readonly publicJwk: { kty: string; kid: string; n: string; e: string };

  constructor() {
    // TypeScript: overloads de generateKeyPairSync não tipam bem o par
    // JWK+PEM juntos — wrapper tipado resolve sem perda de runtime.
    type GenKeyPair = (
      type: "rsa",
      options: {
        modulusLength: number;
        publicKeyEncoding: { type: "spki"; format: "jwk" };
        privateKeyEncoding: { type: "pkcs8"; format: "pem" };
      }
    ) => { publicKey: { n: string; e: string }; privateKey: string };
    const gen = generateKeyPairSync as unknown as GenKeyPair;
    const pair = gen("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "jwk" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    this.privateKey = pair.privateKey;
    this.publicJwk = {
      kty: "RSA",
      kid: this.kid,
      n: pair.publicKey.n,
      e: pair.publicKey.e,
    };
  }

  /** JWKS público do mock (bate com todos os tokens emitidos). */
  jwks(): { kty: string; kid: string; n: string; e: string }[] {
    return [this.publicJwk];
  }

  /** Emite um token de teste (sub fictício, exp em +1h). */
  issue(sub: string, audience: string, extra: Record<string, unknown> = {}): string {
    const header = { alg: "RS256", typ: "JWT", kid: this.kid };
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: this.issuer,
      sub,
      aud: audience,
      iat: now,
      exp: now + 3600,
      ...extra,
    };
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const signingInput = `${b64(header)}.${b64(payload)}`;
    const sign = createSign("RSA-SHA256");
    sign.update(signingInput);
    const signature = sign.sign(this.privateKey, "base64url");
    return `${signingInput}.${signature}`;
  }
}

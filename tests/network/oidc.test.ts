/**
 * NETWORK — testes unitários OIDC (PRT 004 §08).
 * Mock é MOCK: nunca declarar homologação real de autenticação externa
 * com base nestes testes.
 */
import { describe, expect, it } from "vitest";
import {
  fetchDiscovery,
  MockOidcProvider,
  OidcConfigError,
  validateOidcConfig,
  verifyIdToken,
} from "@/lib/network/oidc";

describe("OIDC — validação de configuração", () => {
  it("aceita configuração https completa", () => {
    const cfg = validateOidcConfig({
      issuer: "https://id.conexaonacidade.com.br/realms/conexao",
      authorizationEndpoint: "https://id.conexaonacidade.com.br/auth",
      tokenEndpoint: "https://id.conexaonacidade.com.br/token",
      jwksUri: "https://id.conexaonacidade.com.br/jwks",
      clientId: "portal-network",
      audience: "portal",
    });
    expect(cfg.clientId).toBe("portal-network");
  });

  it("rejeita http (sem fallback inseguro)", () => {
    expect(() =>
      validateOidcConfig({
        issuer: "http://id-inseguro.local",
        authorizationEndpoint: "https://x",
        tokenEndpoint: "https://x",
        jwksUri: "https://x",
        clientId: "x",
      })
    ).toThrow(OidcConfigError);
  });

  it("rejeita endpoints ausentes/inválidos e clientId vazio", () => {
    expect(() => validateOidcConfig({})).toThrow(OidcConfigError);
    expect(() =>
      validateOidcConfig({
        issuer: "https://ok",
        authorizationEndpoint: "https://ok",
        tokenEndpoint: "https://ok",
        jwksUri: "https://ok",
        clientId: "  ",
      })
    ).toThrow(/clientId/);
  });
});

describe("OIDC — discovery (well-known)", () => {
  it("valida documento íntegro e https", async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          issuer: "https://id.exemplo.test",
          authorization_endpoint: "https://id.exemplo.test/auth",
          token_endpoint: "https://id.exemplo.test/token",
          jwks_uri: "https://id.exemplo.test/jwks",
        }),
        { status: 200 }
      )) as typeof fetch;
    const doc = await fetchDiscovery("https://id.exemplo.test", fakeFetch);
    expect(doc.jwks_uri).toBe("https://id.exemplo.test/jwks");
  });

  it("rejeita issuer divergente (possível substituição)", async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          issuer: "https://id-falso.exemplo.test",
          authorization_endpoint: "https://a",
          token_endpoint: "https://b",
          jwks_uri: "https://c",
        }),
        { status: 200 }
      )) as typeof fetch;
    await expect(fetchDiscovery("https://id-real.exemplo.test", fakeFetch)).rejects.toThrow(
      /issuer/
    );
  });

  it("rejeita endpoint não-https no discovery", async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          issuer: "https://id.exemplo.test",
          authorization_endpoint: "http://a",
          token_endpoint: "https://b",
          jwks_uri: "https://c",
        }),
        { status: 200 }
      )) as typeof fetch;
    await expect(fetchDiscovery("https://id.exemplo.test", fakeFetch)).rejects.toThrow(
      /https/
    );
  });
});

describe("OIDC — verificação de ID token (mock claramente identificado)", () => {
  const mock = new MockOidcProvider();

  it("aceita token válido do mock", () => {
    const token = mock.issue("usuario-sintetico-1", "portal-network");
    const claims = verifyIdToken({
      token,
      jwks: mock.jwks(),
      issuer: mock.issuer,
      audience: "portal-network",
    });
    expect(claims.sub).toBe("usuario-sintetico-1");
  });

  it("rejeita token expirado", () => {
    const token = mock.issue("usuario-sintetico-1", "portal-network", {
      iat: Math.floor(Date.now() / 1000) - 7200,
      exp: Math.floor(Date.now() / 1000) - 3600,
    });
    expect(() =>
      verifyIdToken({ token, jwks: mock.jwks(), issuer: mock.issuer, audience: "portal-network" })
    ).toThrow(/expir/);
  });

  it("rejeita audience errada (tempo constante)", () => {
    const token = mock.issue("u", "outra-audiencia");
    expect(() =>
      verifyIdToken({ token, jwks: mock.jwks(), issuer: mock.issuer, audience: "portal-network" })
    ).toThrow(/audience/);
  });

  it("rejeita issuer errado", () => {
    const token = mock.issue("u", "portal-network", { iss: "https://falso.test" });
    expect(() =>
      verifyIdToken({ token, jwks: mock.jwks(), issuer: mock.issuer, audience: "portal-network" })
    ).toThrow(/issuer/);
  });

  it("rejeita assinatura adulterada (tamper no payload)", () => {
    const token = mock.issue("usuario-sintetico-1", "portal-network");
    const [h, p, s] = token.split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    payload.sub = "atacante";
    const tampered = `${h}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${s}`;
    expect(() =>
      verifyIdToken({ token: tampered, jwks: mock.jwks(), issuer: mock.issuer, audience: "portal-network" })
    ).toThrow(/assinatura/);
  });

  it("rejeita token malformado", () => {
    expect(() =>
      verifyIdToken({ token: "nao-e-jwt", jwks: mock.jwks(), issuer: mock.issuer, audience: "x" })
    ).toThrow(/malformado/);
  });

  it("rejeita algoritmo não-RS256", () => {
    const token = mock.issue("u", "portal-network");
    const [h, p, s] = token.split(".");
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    header.alg = "none";
    const tampered = `${Buffer.from(JSON.stringify(header)).toString("base64url")}.${p}.${s}`;
    expect(() =>
      verifyIdToken({ token: tampered, jwks: mock.jwks(), issuer: mock.issuer, audience: "portal-network" })
    ).toThrow(/RS256/);
  });
});

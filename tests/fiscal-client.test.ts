import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  MARCA_MOCK,
  MockFiscalClient,
  HttpFiscalClient,
  ErroRespostaInvalida,
  resolverClienteFiscal,
  type ErroFiscal,
} from "@/lib/comercial/janela2/fiscal-client";

/**
 * PORTAL MÓDULO FISCAL — CLIENTE (DEV): mock embutido + HTTP contra
 * serviço local sintético (node:http, loopback). Nenhuma emissão real;
 * marca MOCK/SIMULATED obrigatória. Fixtures fictícias.
 */

const pedido = {
  tenant_id: "tenant-dev",
  chave_idempotencia: "pedido-ficticio-1",
  dados: { valor_bruto_cents: 375000, descricao: "Serviço sintético" },
};

describe("MockFiscalClient — semântica do motor mock", () => {
  it("emite com marca MOCK e protocolo MOCK; reenvio é idempotente (ja_existia)", async () => {
    const c = new MockFiscalClient();
    const r1 = await c.emitir(pedido);
    expect(r1.marca_mock).toBe(MARCA_MOCK);
    expect(r1.status).toBe("ACEITO_SIMULADO");
    expect(r1.protocolo.startsWith("MOCK-PROT-")).toBe(true);
    const r2 = await c.emitir(pedido);
    expect(r2.ja_existia).toBe(true);
  });
  it("cenários rejeicao/indisponivel/timeout", async () => {
    const c = new MockFiscalClient();
    const rej = await c.emitir({ ...pedido, chave_idempotencia: "p2" }, "rejeicao");
    expect(rej.status).toBe("REJEITADO_SIMULADO");
    expect(rej.motivo).toContain("SIMULADO");
    await expect(c.emitir({ ...pedido, chave_idempotencia: "p3" }, "indisponivel")).rejects.toMatchObject({ codigo: "ERRO_INDISPONIVEL", retryavel: true });
    await expect(c.emitir({ ...pedido, chave_idempotencia: "p4" }, "timeout")).rejects.toMatchObject({ codigo: "ERRO_TIMEOUT", retryavel: true });
  });
  it("consultar de chave inexistente → ERRO_NAO_ENCONTRADO", async () => {
    const c = new MockFiscalClient();
    await expect(c.consultar("tenant-dev", "inexistente")).rejects.toMatchObject({ codigo: "ERRO_NAO_ENCONTRADO" });
  });
});

describe("HttpFiscalClient — CONTRATO-HTTP.md (serviço local sintético)", () => {
  let server: Server;
  let baseUrl: string;
  let comportamento: "ok" | "409" | "503" | "504" | "sem_marca" | "redir" = "ok";

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (comportamento === "redir") {
        res.writeHead(302, { Location: "http://exemplo-malicioso/" });
        res.end();
        return;
      }
      const corpo = JSON.stringify(
        comportamento === "sem_marca"
          ? { status: "ACEITO_SIMULADO", protocolo: "X" }
          : comportamento === "409"
            ? { codigo: "ERRO_CONFLITO_IDEMPOTENCIA", mensagem: "conflito (SIMULADO)", retryavel: false }
            : comportamento === "503"
              ? { codigo: "ERRO_INDISPONIVEL", mensagem: "indisponível (SIMULADO)", retryavel: true }
              : comportamento === "504"
                ? { codigo: "ERRO_TIMEOUT", mensagem: "timeout (SIMULADO)", retryavel: true }
                : { status: "ACEITO_SIMULADO", protocolo: "MOCK-PROT-x", chave_acesso_simulada: "MOCK123", ja_existia: false, motivo: null, marca_mock: MARCA_MOCK }
      );
      res.writeHead(comportamento === "409" ? 409 : comportamento === "503" ? 503 : comportamento === "504" ? 504 : 200, {
        "Content-Type": "application/json",
        "X-Correlacao-Id": String(req.headers["x-correlacao-id"] ?? ""),
      });
      res.end(corpo);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  });

  it("emissão OK com marca; correlação enviada", async () => {
    comportamento = "ok";
    const c = new HttpFiscalClient(baseUrl);
    const r = await c.emitir(pedido);
    expect(r.status).toBe("ACEITO_SIMULADO");
    expect(r.marca_mock).toBe(MARCA_MOCK);
  });
  it("409 → ERRO_CONFLITO_IDEMPOTENCIA não retryável", async () => {
    comportamento = "409";
    const c = new HttpFiscalClient(baseUrl);
    await expect(c.emitir(pedido)).rejects.toMatchObject({ codigo: "ERRO_CONFLITO_IDEMPOTENCIA", retryavel: false });
  });
  it("503/504 → retryável", async () => {
    comportamento = "503";
    await expect(new HttpFiscalClient(baseUrl).emitir(pedido)).rejects.toMatchObject({ codigo: "ERRO_INDISPONIVEL", retryavel: true });
    comportamento = "504";
    await expect(new HttpFiscalClient(baseUrl).emitir(pedido)).rejects.toMatchObject({ codigo: "ERRO_TIMEOUT", retryavel: true });
  });
  it("resposta SEM marca_mock é RECUSADA (ErroRespostaInvalida)", async () => {
    comportamento = "sem_marca";
    const c = new HttpFiscalClient(baseUrl);
    await expect(c.emitir(pedido)).rejects.toBeInstanceOf(ErroRespostaInvalida);
  });
  it("redirecionamento é RECUSADO (anti-SSRF)", async () => {
    comportamento = "redir";
    const c = new HttpFiscalClient(baseUrl);
    await expect(c.emitir(pedido)).rejects.toMatchObject({ codigo: "ERRO_SSRF_REDIRECIONAMENTO" });
  });
  it("URL remota é recusada sem FISCAL_ALLOW_REMOTE (anti-SSRF)", () => {
    expect(() => new HttpFiscalClient("http://192.168.1.5:8084")).toThrow(/loopback/);
    expect(() => new HttpFiscalClient("http://192.168.1.5:8084", { allowRemote: true })).not.toThrow();
  });
});

describe("resolverClienteFiscal — seleção por ambiente", () => {
  it("sem FISCAL_API_URL → mock embutido; com URL → HTTP", () => {
    expect(resolverClienteFiscal({})).toBeInstanceOf(MockFiscalClient);
    expect(resolverClienteFiscal({ FISCAL_API_URL: "http://127.0.0.1:8084" })).toBeInstanceOf(HttpFiscalClient);
  });
});

/**
 * PORTAL MÓDULO FISCAL — CLIENTE DO MOTOR FISCAL (DEV, 2027-01-01).
 * Implementa o CONTRATO-HTTP.md do ATHUSS Fiscal no lado do Portal:
 * FiscalClientContract com DUAS implementações — MockFiscalClient
 * (embutido, cenários injetáveis, sem rede) e HttpFiscalClient (HTTP
 * contra o serviço fiscal, loopback em DEV, anti-SSRF, correlação,
 * timeouts, validação de marca_mock). NUNCA emissão real: o serviço
 * remoto em DEV é o mock (marca "MOCK/SIMULATED" obrigatória em toda
 * resposta — ausência invalida). Seleção por ambiente: FISCAL_API_URL
 * ausente → mock embutido.
 */

import { randomUUID } from "node:crypto";

export const MARCA_MOCK = "MOCK/SIMULATED";

export interface PedidoFiscalHttp {
  tenant_id: string;
  chave_idempotencia: string;
  dados: Record<string, unknown>;
}

export interface ResultadoEmissaoFiscal {
  status: "ACEITO_SIMULADO" | "REJEITADO_SIMULADO";
  protocolo: string;
  chave_acesso: string | null;
  ja_existia: boolean;
  motivo: string | null;
  marca_mock: string;
}

export interface ErroFiscal {
  codigo: string;
  mensagem: string;
  retryavel: boolean;
}

export interface FiscalClientContract {
  readonly nome: string;
  emitir(pedido: PedidoFiscalHttp, cenario?: "sucesso" | "rejeicao" | "indisponivel" | "timeout"): Promise<ResultadoEmissaoFiscal>;
  consultar(tenant: string, chave: string): Promise<{ chave_acesso: string | null; status: string; protocolo: string; marca_mock: string }>;
  cancelar(tenant: string, chave: string, motivo: string): Promise<{ chave_acesso: string | null; status: string; protocolo: string; marca_mock: string }>;
}

export class ErroRespostaInvalida extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroRespostaInvalida";
  }
}

/* ------------------------------------------------------------------ */
/* MOCK EMBUTIDO — espelha a semântica do MockFiscalEngine (P-1).      */
/* Sem rede; idempotência por (tenant, chave); cenários injetáveis.    */
/* ------------------------------------------------------------------ */

export class MockFiscalClient implements FiscalClientContract {
  readonly nome = "mock-embutido";
  private memoria = new Map<string, ResultadoEmissaoFiscal>();
  private porChaveAcesso = new Map<string, ResultadoEmissaoFiscal>();

  private protocolo(chave: string): string {
    return `MOCK-PROT-${chave.slice(0, 12)}`;
  }

  async emitir(
    pedido: PedidoFiscalHttp,
    cenario: "sucesso" | "rejeicao" | "indisponivel" | "timeout" = "sucesso"
  ): Promise<ResultadoEmissaoFiscal> {
    const chave = `${pedido.tenant_id}:${pedido.chave_idempotencia}`;
    const existente = this.memoria.get(chave);
    if (existente) return { ...existente, ja_existia: true };

    if (cenario === "indisponivel") {
      throw { codigo: "ERRO_INDISPONIVEL", mensagem: "Serviço fiscal indisponível (SIMULADO)", retryavel: true } satisfies ErroFiscal;
    }
    if (cenario === "timeout") {
      throw { codigo: "ERRO_TIMEOUT", mensagem: "Tempo esgotado (SIMULADO)", retryavel: true } satisfies ErroFiscal;
    }
    const resultado: ResultadoEmissaoFiscal =
      cenario === "rejeicao"
        ? {
            status: "REJEITADO_SIMULADO",
            protocolo: this.protocolo(chave),
            chave_acesso: `MOCK${chave.replace(/[^0-9a-f]/gi, "")}${"0".repeat(Math.max(0, 46 - chave.length))}`.slice(0, 50),
            ja_existia: false,
            motivo: "rejeição simulada (SIMULADO)",
            marca_mock: MARCA_MOCK,
          }
        : {
            status: "ACEITO_SIMULADO",
            protocolo: this.protocolo(chave),
            chave_acesso: `MOCK${chave.replace(/[^0-9a-f]/gi, "")}`.padEnd(50, "0").slice(0, 50),
            ja_existia: false,
            motivo: null,
            marca_mock: MARCA_MOCK,
          };
    this.memoria.set(chave, resultado);
    if (resultado.chave_acesso) this.porChaveAcesso.set(resultado.chave_acesso, resultado);
    return resultado;
  }

  async consultar(tenant: string, chaveAcesso: string) {
    const r = this.porChaveAcesso.get(chaveAcesso);
    if (!r) throw { codigo: "ERRO_NAO_ENCONTRADO", mensagem: "Documento não encontrado (SIMULADO)", retryavel: false } satisfies ErroFiscal;
    return { chave_acesso: r.chave_acesso, status: r.status, protocolo: r.protocolo, marca_mock: r.marca_mock };
  }

  async cancelar(tenant: string, chaveAcesso: string, _motivo: string) {
    const r = await this.consultar(tenant, chaveAcesso);
    return { ...r, status: "CANCELADO_SIMULADO", protocolo: `MOCK-CANC-${chaveAcesso.slice(0, 12)}` };
  }
}

/* ------------------------------------------------------------------ */
/* CLIENTE HTTP — CONTRATO-HTTP.md do ATHUSS Fiscal (DEV: loopback).   */
/* Anti-SSRF: sem redirecionamento; host permitido somente loopback    */
/* (salvo FISCAL_ALLOW_REMOTE=1 explícito); sem credencial em URL.     */
/* ------------------------------------------------------------------ */

export class HttpFiscalClient implements FiscalClientContract {
  readonly nome = "http";
  constructor(
    private baseUrl: string,
    private opts: { timeoutMs?: number; token?: string | null; allowRemote?: boolean } = {}
  ) {
    const url = new URL(baseUrl);
    const isLoopback = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "::1";
    if (!isLoopback && !opts.allowRemote) {
      throw new Error("FISCAL_API_URL deve ser loopback em DEV (anti-SSRF) — FISCAL_ALLOW_REMOTE=1 para exceção explícita.");
    }
  }

  private async chamar<T>(
    metodo: string,
    caminho: string,
    corpo?: unknown
  ): Promise<T> {
    const timeoutMs = this.opts.timeoutMs ?? 5000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Correlacao-Id": randomUUID(),
    };
    if (this.opts.token) headers.Authorization = `Bearer ${this.opts.token}`;
    try {
      const response = await fetch(`${this.baseUrl}${caminho}`, {
        method: metodo,
        headers,
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        redirect: "manual",
        signal: controller.signal,
      });
      if (response.status >= 300 && response.status < 400) {
        throw { codigo: "ERRO_SSRF_REDIRECIONAMENTO", mensagem: "Redirecionamento recusado (anti-SSRF).", retryavel: false } satisfies ErroFiscal;
      }
      const texto = await response.text();
      let payload: Record<string, unknown> | null = null;
      try {
        payload = texto ? (JSON.parse(texto) as Record<string, unknown>) : null;
      } catch {
        payload = null;
      }
      if (!response.ok) {
        const codigo = String(payload?.codigo ?? `HTTP_${response.status}`);
        const retryavel = payload?.retryavel === true || response.status === 503 || response.status === 504;
        throw { codigo, mensagem: String(payload?.mensagem ?? texto.slice(0, 200)), retryavel } satisfies ErroFiscal;
      }
      if (!payload || payload.marca_mock !== MARCA_MOCK) {
        throw new ErroRespostaInvalida("Resposta sem marca_mock MOCK/SIMULATED — inválida (nunca aceitar resposta não marcada).");
      }
      return payload as T;
    } catch (e) {
      if (e instanceof ErroRespostaInvalida) throw e;
      if ((e as { codigo?: string }).codigo) throw e;
      if ((e as { name?: string }).name === "AbortError") {
        throw { codigo: "ERRO_TIMEOUT", mensagem: "Tempo esgotado na chamada fiscal.", retryavel: true } satisfies ErroFiscal;
      }
      throw { codigo: "ERRO_REDE", mensagem: e instanceof Error ? e.message : "falha de rede", retryavel: true } satisfies ErroFiscal;
    } finally {
      clearTimeout(timer);
    }
  }

  async emitir(
    pedido: PedidoFiscalHttp,
    cenario?: "sucesso" | "rejeicao" | "indisponivel" | "timeout"
  ): Promise<ResultadoEmissaoFiscal> {
    if (cenario && cenario !== "sucesso") {
      // Cenários forçados usam o endpoint /v1/cenario do serviço mock.
      await this.chamar("POST", "/v1/cenario", { tenant_id: pedido.tenant_id, cenario });
    }
    const r = await this.chamar<Record<string, unknown>>("POST", "/v1/emissoes", pedido);
    return {
      status: String(r.status) as ResultadoEmissaoFiscal["status"],
      protocolo: String(r.protocolo ?? ""),
      chave_acesso: typeof r.chave_acesso_simulada === "string" ? r.chave_acesso_simulada : null,
      ja_existia: r.ja_existia === true,
      motivo: typeof r.motivo === "string" ? r.motivo : null,
      marca_mock: MARCA_MOCK,
    };
  }

  async consultar(tenant: string, chave: string) {
    const r = await this.chamar<Record<string, unknown>>("GET", `/v1/emissoes/${encodeURIComponent(tenant)}/${encodeURIComponent(chave)}`);
    return {
      chave_acesso: typeof r.chave_acesso_simulada === "string" ? r.chave_acesso_simulada : null,
      status: String(r.status ?? ""),
      protocolo: String(r.protocolo ?? ""),
      marca_mock: MARCA_MOCK,
    };
  }

  async cancelar(tenant: string, chaveAcesso: string, motivo: string) {
    const r = await this.chamar<Record<string, unknown>>("POST", "/v1/cancelamentos", {
      tenant_id: tenant,
      chave_acesso: chaveAcesso,
      motivo,
    });
    return {
      chave_acesso: typeof r.chave_acesso_simulada === "string" ? r.chave_acesso_simulada : null,
      status: String(r.status ?? ""),
      protocolo: String(r.protocolo ?? ""),
      marca_mock: MARCA_MOCK,
    };
  }
}

/* ------------------------------------------------------------------ */
/* SELEÇÃO DO CLIENTE (ambiente)                                       */
/* ------------------------------------------------------------------ */

export function resolverClienteFiscal(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): FiscalClientContract {
  const url = env.FISCAL_API_URL;
  if (url) {
    return new HttpFiscalClient(url, {
      token: env.FISCAL_API_TOKEN ?? null,
      allowRemote: env.FISCAL_ALLOW_REMOTE === "1",
    });
  }
  return new MockFiscalClient();
}

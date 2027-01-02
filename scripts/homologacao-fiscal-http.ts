/**
 * HOMOLOGAÇÃO HTTP DEV — Portal ↔ ATHUSS Fiscal (script de evidência).
 * Uso: npx tsx scripts/homologacao-fiscal-http.ts
 * Requer o serviço MOCK do ATHUSS Fiscal em 127.0.0.1:8084
 * (uvicorn athuss.mock_service_http:app). Dados FICTÍCIOS; nenhuma
 * emissão real; marca MOCK/SIMULATED obrigatória em toda resposta.
 */

import { HttpFiscalClient, MARCA_MOCK, type ErroFiscal } from "@/lib/comercial/janela2/fiscal-client";

function isErro(e: unknown): e is ErroFiscal {
  return typeof e === "object" && e !== null && typeof (e as { codigo?: unknown }).codigo === "string";
}

async function main() {
  const cliente = new HttpFiscalClient("http://127.0.0.1:8084", { timeoutMs: 5000 });
  const resultados: string[] = [];
  const ok = (nome: string, pass: boolean, detalhe = "") => {
    resultados.push(`${pass ? "PASS" : "FAIL"}  ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  };

  // 1) identificação
  const info = await cliente["chamar"]<Record<string, unknown>>("GET", "/v1/identificar").catch((e) => null);
  ok("identificar (notasbr mock)", info !== null && info.marca_mock === MARCA_MOCK, info ? `${info.nome} ${info.versao}` : "");

  // 2) emissão fictícia ACEITA
  const pedido = {
    tenant_id: "tenant-homologacao",
    chave_idempotencia: "homolog-20270102-001",
    dados: { valor: "123.00", descricao: "Serviço sintético de homologação", tomador: { nome: "Tomador Fictício" } },
  };
  const r1 = await cliente.emitir(pedido);
  ok("emitir ACEITO_SIMULADO", r1.status === "ACEITO_SIMULADO" && r1.marca_mock === MARCA_MOCK, r1.protocolo);

  // 3) idempotência: mesmo pedido → ja_existia, MESMO protocolo (nunca reemissão)
  const r2 = await cliente.emitir(pedido);
  ok("idempotência (ja_existia + mesmo protocolo)", r2.ja_existia === true && r2.protocolo === r1.protocolo, r2.protocolo);

  // 4) consulta por CHAVE DE ACESSO (semântica do serviço)
  const cons = await cliente.consultar("tenant-homologacao", r1.chave_acesso ?? "");
  ok("consultar por chave de acesso", cons.status === "ACEITO_SIMULADO" && cons.marca_mock === MARCA_MOCK, cons.protocolo);

  // 5) rejeição (cenário)
  const rej = await cliente.emitir({ ...pedido, chave_idempotencia: "homolog-20270102-002" }, "rejeicao");
  ok("cenário rejeicao → REJEITADO_SIMULADO", rej.status === "REJEITADO_SIMULADO", rej.motivo ?? "");

  // 6) conflito de idempotência: mesma chave com corpo DIVERGENTE → 409
  try {
    await cliente.emitir({ ...pedido, dados: { ...pedido.dados, valor: "999.00" } });
    ok("conflito de idempotência (409)", false, "não lançou erro");
  } catch (e) {
    ok("conflito de idempotência (409)", isErro(e) && e.codigo === "ERRO_CONFLITO_IDEMPOTENCIA", isErro(e) ? e.codigo : "?");
  }

  // 7) indisponível e timeout (retryáveis)
  for (const cenario of ["indisponivel", "timeout"] as const) {
    try {
      await cliente.emitir({ ...pedido, chave_idempotencia: `homolog-${cenario}` }, cenario);
      ok(`cenário ${cenario}`, false, "não lançou");
    } catch (e) {
      ok(`cenário ${cenario} (retryável)`, isErro(e) && e.retryavel === true, isErro(e) ? e.codigo : "?");
    }
  }

  // 8) cancelamento (documento simulado, por chave de acesso)
  const canc = await cliente.cancelar("tenant-homologacao", r1.chave_acesso ?? "", "cancelamento de homologação (SIMULADO)");
  ok("cancelar (CANCELADO_SIMULADO)", canc.status === "CANCELADO_SIMULADO" && canc.marca_mock === MARCA_MOCK, canc.protocolo);

  // 9) isolamento: consulta de tenant alheio com chave válida → 403/404 (não vaza existência)
  try {
    await cliente.consultar("tenant-inexistente", r1.chave_acesso ?? "");
    ok("isolamento multi-tenant", false, "não lançou");
  } catch (e) {
    ok("isolamento multi-tenant", isErro(e) && (e.codigo === "ERRO_NAO_AUTORIZADO" || e.codigo === "ERRO_NAO_ENCONTRADO"), isErro(e) ? e.codigo : "?");
  }

  console.log(resultados.join("\n"));
  const falhas = resultados.filter((r) => r.startsWith("FAIL")).length;
  console.log(`\nRESULTADO: ${resultados.length - falhas}/${resultados.length} PASS`);
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("HOMOLOGAÇÃO FALHOU:", e instanceof Error ? e.message : e);
  process.exit(1);
});

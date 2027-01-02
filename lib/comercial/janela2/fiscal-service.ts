/**
 * PORTAL MÓDULO FISCAL — SERVIÇO (DEV): sincronização de estados,
 * tratamento de falhas e PREVENÇÃO DE EMISSÕES DUPLICADAS.
 * Regras: somente de "preparado" → envio; reenvio com a MESMA chave é
 * idempotente (ja_existia — nunca reemissão); erro retryável volta a
 * "preparado" SEM perder a chave (nova tentativa reutiliza a mesma —
 * o motor garante idempotência); conflito de idempotência vira "erro"
 * definitivo com motivo. NENHUMA emissão real — cliente MOCK/HTTP-mock.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { fiscalEmissions } from "@/lib/db/schema/comercial";
import {
  type ErroFiscal,
  type FiscalClientContract,
  type PedidoFiscalHttp,
} from "@/lib/comercial/janela2/fiscal-client";

export interface SyncResult {
  ok: boolean;
  status: string;
  protocolo: string | null;
  chaveAcesso: string | null;
  jaExistia: boolean;
  motivo: string | null;
  retryavel: boolean;
}

function isErroFiscal(e: unknown): e is ErroFiscal {
  return (
    typeof e === "object" &&
    e !== null &&
    typeof (e as { codigo?: unknown }).codigo === "string" &&
    typeof (e as { retryavel?: unknown }).retryavel === "boolean"
  );
}

/**
 * Envia ao motor fiscal e SINCRONIZA o estado da emissão no banco.
 * Prevenção de duplicados: a chave de idempotência nasce no preparo
 * (UNIQUE no banco) e é REUTILIZADA em toda tentativa; o motor devolve
 * ja_existia em vez de reemitir.
 */
export async function enviarESincronizar(
  db: Db,
  client: FiscalClientContract,
  emissionId: string,
  tenantId: string,
  cenario?: "sucesso" | "rejeicao" | "indisponivel" | "timeout"
): Promise<SyncResult> {
  const emission = await db.query.fiscalEmissions.findFirst({
    where: eq(fiscalEmissions.id, emissionId),
  });
  if (!emission) return { ok: false, status: "erro", protocolo: null, chaveAcesso: null, jaExistia: false, motivo: "emissao_nao_encontrada", retryavel: false };
  if (emission.status !== "preparado" && emission.status !== "erro") {
    return { ok: false, status: emission.status, protocolo: emission.protocolo, chaveAcesso: emission.chaveAcesso, jaExistia: false, motivo: `status_${emission.status}_nao_enviavel`, retryavel: false };
  }

  const pedido: PedidoFiscalHttp = {
    tenant_id: tenantId,
    chave_idempotencia: emission.chaveIdempotencia,
    dados: {
      // Contrato do serviço: valor como decimal em texto + descricao +
      // tomador nomeado — os centavos vêm da emissão (nada inventado).
      valor: emission.valorBrutoCents != null ? (emission.valorBrutoCents / 100).toFixed(2) : null,
      descricao: "Publicidade (DEV)",
      tomador: { nome: emission.tomadorNome },
    },
  };

  try {
    await db
      .update(fiscalEmissions)
      .set({ status: "enviado_emissor", updatedAt: new Date() })
      .where(eq(fiscalEmissions.id, emissionId));

    const resultado = await client.emitir(pedido, cenario);

    const novoStatus = resultado.status === "ACEITO_SIMULADO" ? "autorizada_mock" : "rejeitada";
    await db
      .update(fiscalEmissions)
      .set({
        status: novoStatus,
        protocolo: resultado.protocolo,
        chaveAcesso: resultado.chave_acesso ?? undefined,
        marcaMock: resultado.marca_mock,
        motivo: resultado.motivo ?? undefined,
        emissaoEm: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fiscalEmissions.id, emissionId));

    return {
      ok: true,
      status: novoStatus,
      protocolo: resultado.protocolo,
      chaveAcesso: resultado.chave_acesso,
      jaExistia: resultado.ja_existia,
      motivo: resultado.motivo,
      retryavel: false,
    };
  } catch (e) {
    if (isErroFiscal(e)) {
      // Falha retryável: volta a "preparado" com a MESMA chave (o motor
      // garante idempotência — nunca duplicar). Conflito: erro definitivo.
      const definitivo = !e.retryavel;
      await db
        .update(fiscalEmissions)
        .set({
          status: definitivo ? "erro" : "preparado",
          motivo: `${e.codigo}: ${e.mensagem}`,
          updatedAt: new Date(),
        })
        .where(eq(fiscalEmissions.id, emissionId));
      return {
        ok: false,
        status: definitivo ? "erro" : "preparado",
        protocolo: null,
        chaveAcesso: null,
        jaExistia: false,
        motivo: `${e.codigo}: ${e.mensagem}`,
        retryavel: e.retryavel,
      };
    }
    await db
      .update(fiscalEmissions)
      .set({ status: "preparado", motivo: "falha_desconhecida", updatedAt: new Date() })
      .where(eq(fiscalEmissions.id, emissionId));
    return {
      ok: false,
      status: "preparado",
      protocolo: null,
      chaveAcesso: null,
      jaExistia: false,
      motivo: "falha_desconhecida",
      retryavel: true,
    };
  }
}

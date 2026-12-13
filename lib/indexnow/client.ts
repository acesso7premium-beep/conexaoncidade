/**
 * PRT 012 FASE F — INDEXNOW (cliente + fila, decisão 4 autorizada).
 * Protocolo: POST https://api.indexnow.org/indexnow — a chave está em
 * `/<chave>.txt` na raiz (PRT 011). Idempotência por URL+revisão;
 * retry com backoff; resposta real registrada (SUBMISSAO_ACEITA ≠
 * INDEXACAO_CONFIRMADA — nunca confundir).
 */
import { and, eq, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  indexnowSubmissions,
  indexnowSubmissions as sub,
} from "@/lib/db/schema/indexnow";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/** Lote máximo oficial: 10.000 URLs por chamada (mantemos 500 por segurança de quota). */
export const INDEXNOW_BATCH_LIMIT = 500;

export type IndexNowStatus =
  | "pendente"
  | "aceita"
  | "recusada"
  | "erro"
  | "expirada";

/**
 * Constrói o corpo JSON do protocolo (puro, testável).
 * keyLocation: URL pública do arquivo de chave.
 */
export function indexnowPayload(host: string, key: string, keyLocation: string, urls: string[]) {
  return {
    host,
    key,
    keyLocation,
    urlList: urls,
  };
}

/** Submete um lote ao endpoint oficial. Retorna o corpo bruto + status HTTP. */
export async function submitToIndexNow(
  payload: Record<string, unknown>
): Promise<{ status: number; body: string; ok: boolean }> {
  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const body = await res.text();
  return { status: res.status, body, ok: res.status === 200 || res.status === 202 };
}

/**
 * Enfileira URLs (upsert idempotente por URL+revisão) e processa o lote
 * imediatamente. Nunca sobe: páginas privadas, rascunhos, ambientes de
 * desenvolvimento — o chamador filtra por elegibilidade.
 */
export async function enqueueAndSubmit(
  urls: { url: string; revision: string }[],
  options: { host: string; key: string; keyLocation: string }
): Promise<{ enqueued: number; accepted: number; rejected: number; errored: number }> {
  const db = getDb();
  if (!db) return { enqueued: 0, accepted: 0, rejected: 0, errored: 0 };

  const unique = new Map<string, string>();
  for (const u of urls) if (!unique.has(u.url)) unique.set(u.url, u.revision);
  const list = [...unique.entries()].map(([url, revision]) => ({ url, revision }));

  if (list.length === 0) return { enqueued: 0, accepted: 0, rejected: 0, errored: 0 };

  const now = new Date();
  await db
    .insert(indexnowSubmissions)
    .values(list.map((l) => ({ url: l.url, revision: l.revision, status: "pendente", createdAt: now })))
    .onConflictDoNothing({ target: [indexnowSubmissions.url, indexnowSubmissions.revision] });

  // Processa os pendentes (limite por lote; backoff no next_retry_at)
  const due = await db.query.indexnowSubmissions.findMany({
    where: and(
      eq(sub.status, "pendente"),
      sql`(${sub.nextRetryAt} IS NULL OR ${sub.nextRetryAt} <= now())`
    ),
    limit: INDEXNOW_BATCH_LIMIT,
  });

  let accepted = 0;
  let rejected = 0;
  let errored = 0;
  if (due.length > 0) {
    const payload = indexnowPayload(options.host, options.key, options.keyLocation, due.map((d) => d.url));
    const result = await submitToIndexNow(payload).catch(() => ({ status: 0, body: "network error", ok: false }));
    if (result.ok) {
      accepted = due.length;
      await db
        .update(sub)
        .set({ status: "aceita", httpStatus: result.status, responseBody: result.body.slice(0, 500), updatedAt: new Date() })
        .where(sql`${sub.id} IN ${due.map((d) => d.id)}`);
    } else {
      // 403/422 (chave/domínio) = recusada definitiva; 429/5xx = retry com backoff
      const retryable = result.status === 429 || result.status >= 500;
      if (retryable) {
        errored = due.length;
        const backoff = new Date(Date.now() + 60 * 60 * 1000); // 1h
        await db
          .update(sub)
          .set({ attempts: sql`${sub.attempts} + 1`, nextRetryAt: backoff, lastError: result.body.slice(0, 300), updatedAt: new Date() })
          .where(sql`${sub.id} IN ${due.map((d) => d.id)}`);
      } else {
        rejected = due.length;
        await db
          .update(sub)
          .set({ status: "recusada", httpStatus: result.status, responseBody: result.body.slice(0, 500), updatedAt: new Date() })
          .where(sql`${sub.id} IN ${due.map((d) => d.id)}`);
      }
    }
  }

  return { enqueued: list.length, accepted, rejected, errored };
}

/** Revisão idempotente de uma URL pública (slug + status + última atualização). */
export function urlRevision(slug: string, updatedAt: Date | null): string {
  return `${slug}:${updatedAt ? updatedAt.getTime() : 0}`;
}

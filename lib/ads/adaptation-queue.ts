/**
 * PRT 012 FASE E (O04/F03/F07) — FILA PERSISTENTE DE ADAPTAÇÃO GRÁFICA.
 *
 * Mecanismo equivalente à fila, compatível com a arquitetura existente:
 * persistência no StorageProvider (mesmo do banco de mídia/criativos),
 * sem schema novo de banco. Idempotência por hash origem+alvo+parâmetros.
 * Runner: invocação explícita (decisão PRT 024 §6 preservada) — o claim é
 * seguro sob a premissa de runner único por vez (documentada).
 */
import { createHash, randomUUID } from "node:crypto";
import type { StorageProvider } from "@/lib/providers/interfaces";

export type AdaptationJobStatus = "pendente" | "processando" | "concluido" | "falha" | "cancelado";

export interface AdaptationJobInput {
  sourceKey: string;
  sourceHash: string;
  targetFormatKey: string;
  /** parâmetros opcionais (ex.: cor de fundo) — entram na idempotência */
  params?: Record<string, string>;
}

export interface AdaptationJob extends AdaptationJobInput {
  id: string;
  idempotencyKey: string;
  status: AdaptationJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  resultKey: string | null;
  manifest: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

interface QueueIndex {
  items: Array<{ id: string; idempotencyKey: string; status: AdaptationJobStatus; updatedAt: string }>;
}

const INDEX_KEY = "ads/adaptacoes/fila/_index.json";
const MAX_ATTEMPTS = 3;

function itemKey(id: string): string {
  return `ads/adaptacoes/fila/${id}.json`;
}

export function jobIdempotencyKey(input: AdaptationJobInput): string {
  const params = input.params ? JSON.stringify(Object.entries(input.params).sort()) : "{}";
  return createHash("sha256")
    .update(`${input.sourceHash}:${input.targetFormatKey}:${params}`)
    .digest("hex");
}

export class AdaptationQueue {
  constructor(private readonly storage: StorageProvider) {}

  private async readIndex(): Promise<QueueIndex> {
    const buf = await this.storage.get(INDEX_KEY);
    if (!buf) return { items: [] };
    try {
      return JSON.parse(buf.toString("utf8")) as QueueIndex;
    } catch {
      return { items: [] };
    }
  }

  private async writeIndex(index: QueueIndex): Promise<void> {
    await this.storage.put(INDEX_KEY, Buffer.from(JSON.stringify(index)), "application/json");
  }

  private async writeJob(job: AdaptationJob): Promise<void> {
    await this.storage.put(itemKey(job.id), Buffer.from(JSON.stringify(job)), "application/json");
  }

  async enqueue(input: AdaptationJobInput): Promise<{ job: AdaptationJob; created: boolean }> {
    const idempotencyKey = jobIdempotencyKey(input);
    const index = await this.readIndex();
    const existing = index.items.find((i) => i.idempotencyKey === idempotencyKey && i.status !== "cancelado");
    if (existing) {
      const buf = await this.storage.get(itemKey(existing.id));
      if (buf) return { job: JSON.parse(buf.toString("utf8")) as AdaptationJob, created: false };
    }
    const now = new Date().toISOString();
    const job: AdaptationJob = {
      id: randomUUID(),
      idempotencyKey,
      sourceKey: input.sourceKey,
      sourceHash: input.sourceHash,
      targetFormatKey: input.targetFormatKey,
      params: input.params,
      status: "pendente",
      attempts: 0,
      maxAttempts: MAX_ATTEMPTS,
      lastError: null,
      resultKey: null,
      manifest: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.writeJob(job);
    index.items.push({ id: job.id, idempotencyKey, status: job.status, updatedAt: now });
    await this.writeIndex(index);
    return { job, created: true };
  }

  async list(status?: AdaptationJobStatus): Promise<AdaptationJob[]> {
    const index = await this.readIndex();
    const filtered = status ? index.items.filter((i) => i.status === status) : index.items;
    const jobs: AdaptationJob[] = [];
    for (const entry of filtered) {
      const buf = await this.storage.get(itemKey(entry.id));
      if (buf) jobs.push(JSON.parse(buf.toString("utf8")) as AdaptationJob);
    }
    return jobs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** Claim do próximo pendente — seguro sob runner único (documentado). */
  async claimNext(): Promise<AdaptationJob | null> {
    const index = await this.readIndex();
    const next = index.items.find((i) => i.status === "pendente");
    if (!next) return null;
    const buf = await this.storage.get(itemKey(next.id));
    if (!buf) return null;
    const job = JSON.parse(buf.toString("utf8")) as AdaptationJob;
    job.status = "processando";
    job.updatedAt = new Date().toISOString();
    await this.writeJob(job);
    next.status = "processando";
    next.updatedAt = job.updatedAt;
    await this.writeIndex(index);
    return job;
  }

  async complete(id: string, resultKey: string, manifest: Record<string, unknown>): Promise<void> {
    const job = await this.get(id);
    if (!job) return;
    job.status = "concluido";
    job.resultKey = resultKey;
    job.manifest = manifest;
    job.updatedAt = new Date().toISOString();
    await this.writeJob(job);
    await this.patchIndex(id, job.status, job.updatedAt);
  }

  async fail(id: string, error: string): Promise<void> {
    const job = await this.get(id);
    if (!job) return;
    job.attempts += 1;
    job.lastError = error;
    job.status = job.attempts >= job.maxAttempts ? "falha" : "pendente";
    job.updatedAt = new Date().toISOString();
    await this.writeJob(job);
    await this.patchIndex(id, job.status, job.updatedAt);
  }

  async cancel(id: string): Promise<void> {
    const job = await this.get(id);
    if (!job) return;
    job.status = "cancelado";
    job.updatedAt = new Date().toISOString();
    await this.writeJob(job);
    await this.patchIndex(id, job.status, job.updatedAt);
  }

  async retry(id: string): Promise<void> {
    const job = await this.get(id);
    if (!job || job.status !== "falha") return;
    job.attempts = 0;
    job.lastError = null;
    job.status = "pendente";
    job.updatedAt = new Date().toISOString();
    await this.writeJob(job);
    await this.patchIndex(id, job.status, job.updatedAt);
  }

  async get(id: string): Promise<AdaptationJob | null> {
    const buf = await this.storage.get(itemKey(id));
    return buf ? (JSON.parse(buf.toString("utf8")) as AdaptationJob) : null;
  }

  private async patchIndex(id: string, status: AdaptationJobStatus, updatedAt: string): Promise<void> {
    const index = await this.readIndex();
    const entry = index.items.find((i) => i.id === id);
    if (entry) {
      entry.status = status;
      entry.updatedAt = updatedAt;
      await this.writeIndex(index);
    }
  }
}

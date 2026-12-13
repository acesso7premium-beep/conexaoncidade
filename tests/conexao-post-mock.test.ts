/**
 * PRT 024 FASE D — INTEGRAÇÃO CONEXÃO POST COM MOCK LOCAL (contrato B5/CP 019).
 *
 * Requisitos do ambiente local:
 *   - mock CP:  node /tmp/fasec-cp-mock/server.mjs  (127.0.0.1:8139)
 *   - banco:    docker conexao-postgres-prt021 → portal_fasec (127.0.0.1:5462)
 *
 * Nenhuma chamada externa real. Cobre o fluxo §5 da missão:
 *   publicação → enfileiramento → confirmação na CP (mock B5) →
 *   idempotência, retentativas limitadas (backoff + dead letter) e
 *   falha isolada por destino.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, ne } from "drizzle-orm";

process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://conexao:conexao@127.0.0.1:5462/portal_fasec";
process.env.CPOST_API_URL = "http://127.0.0.1:8139";
process.env.CPOST_SERVICE_KEY = "fasec-cp-mock-portal-key";
process.env.NEXT_PUBLIC_SITE_URL = "https://conexaonacidade.com.br";

import { getDb } from "@/lib/db";
import { distributionJobs } from "@/lib/db/schema/distribution";
import { createArticle } from "@/lib/services/article-service";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { enqueueDistributionJob, runPendingJobs } from "@/lib/jobs";

const CPOST = "http://127.0.0.1:8139";
const UNIQ = Date.now().toString(36);

async function seedDistribution(distId: string, articleRef: string, title: string) {
  const res = await fetch(`${CPOST}/api/cpost/portal/suggestions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CPost-Service-Id": "mock-cpost-local",
      "X-CPost-Service-Token": "mock-cpost-token-fasec-d",
      "X-Idempotency-Key": `seed-${distId}`,
    },
    body: JSON.stringify({
      distribution_id: distId,
      post_id: `post-${distId}`,
      business_id: "biz-fixture-fasec-d",
      article_ref: articleRef,
      payload: { title, body: "Conteúdo sugerido pela empresa fixture (FASE D)." },
    }),
  });
  expect([200, 201]).toContain(res.status);
}

async function mockConfig(patch: Record<string, unknown>) {
  const res = await fetch(`${CPOST}/mock/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  expect(res.ok).toBe(true);
}

async function mockState(): Promise<{
  distributions: Array<{
    id: string;
    status: string;
    portal_url: string | null;
    confirm_count: number;
    destinations: Record<string, { status: string; error?: string }>;
  }>;
}> {
  const res = await fetch(`${CPOST}/mock/state`);
  expect(res.ok).toBe(true);
  return res.json();
}

async function findJob(articleId: string) {
  const db = getDb();
  return db!.query.distributionJobs.findFirst({
    where: and(eq(distributionJobs.articleId, articleId), eq(distributionJobs.channel, "conexao_post")),
  });
}

async function makeArticle(label: string) {
  const actor = await getSystemActor();
  const slug = `fixture-cpost-fased-${label}-${UNIQ}`;
  const result = await createArticle(actor, {
    title: `Fixture Conexão Post FASE D — ${label} ${UNIQ}`,
    slug,
    content: "<p>Conteúdo fixture da FASE D — integração Conexão Post (mock local).</p>",
    fonte: "Fixture FASE D",
    nature: "noticia_jornalistica",
  });
  expect(result.errors ?? null).toBeNull();
  const articleId = result.article!.id;
  expect(articleId).toBeTruthy();
  return { articleId, slug };
}

const NEUTRALIZED: { id: string; nextRetryAt: Date | null }[] = [];
const NEUTRALIZE_AT = new Date(Date.now() + 24 * 3600_000);

beforeAll(async () => {
  // 1) Mock precisa estar no ar — sem ele o teste falha honestamente.
  const health = await fetch(`${CPOST}/healthz`).catch(() => null);
  expect(health?.ok, "mock CP não está em execução (node /tmp/fasec-cp-mock/server.mjs)").toBe(true);

  // 2) Neutraliza (reversível) jobs devidos de OUTROS canais para o runner
  // desta suíte não disparar traduções/redes/ID alheios ao teste.
  const db = getDb();
  expect(db, "DATABASE_URL indisponível").toBeTruthy();
  const due = await db!.query.distributionJobs.findMany({
    where: and(
      ne(distributionJobs.channel, "conexao_post"),
      inArray(distributionJobs.status, ["pendente", "erro"])
    ),
  });
  for (const job of due) {
    NEUTRALIZED.push({ id: job.id, nextRetryAt: job.nextRetryAt });
  }
  if (due.length > 0) {
    await db!
      .update(distributionJobs)
      .set({ nextRetryAt: NEUTRALIZE_AT, updatedAt: new Date() })
      .where(and(ne(distributionJobs.channel, "conexao_post"), inArray(distributionJobs.status, ["pendente", "erro"])));
  }
  await mockConfig({ failNext: 0, failDestinations: [], failStatus: 500 });
});

afterAll(async () => {
  // Restaura jobs neutralizados ao estado original (banco local descartável —
  // ainda assim nada é destruído).
  const db = getDb();
  if (!db || NEUTRALIZED.length === 0) return;
  for (const job of NEUTRALIZED) {
    await db
      .update(distributionJobs)
      .set({ nextRetryAt: job.nextRetryAt, updatedAt: new Date() })
      .where(eq(distributionJobs.id, job.id));
  }
  await mockConfig({ failNext: 0, failDestinations: [] });
});

describe("FASE D — Conexão Post (mock B5 local)", () => {
  it("fluxo completo: publicar → enfileirar → runner confirma PUBLICADA no mock", async () => {
    const { articleId, slug } = await makeArticle("e2e");
    await seedDistribution(`dist-e2e-${UNIQ}`, slug, `Fixture e2e ${UNIQ}`);

    const enq = await enqueueDistributionJob(articleId, "conexao_post");
    expect(enq.created).toBe(true);

    await runPendingJobs(20);

    const job = await findJob(articleId);
    expect(job?.status).toBe("publicado");
    expect(job?.externalId).toBe(`dist-e2e-${UNIQ}`);

    const state = await mockState();
    const dist = state.distributions.find((d) => d.id === `dist-e2e-${UNIQ}`);
    expect(dist?.status).toBe("PUBLICADA");
    expect(dist?.portal_url).toBe(`https://conexaonacidade.com.br/noticia/${slug}`);
    expect(dist?.confirm_count).toBe(1);
  });

  it("reenfileiramento duplicado é no-op (UNIQUE article+channel) — sem nova confirmação", async () => {
    const { articleId, slug } = await makeArticle("dup");
    await seedDistribution(`dist-dup-${UNIQ}`, slug, `Fixture dup ${UNIQ}`);

    expect((await enqueueDistributionJob(articleId, "conexao_post")).created).toBe(true);
    expect((await enqueueDistributionJob(articleId, "conexao_post")).created).toBe(false);

    await runPendingJobs(20);

    const state = await mockState();
    const dist = state.distributions.find((d) => d.id === `dist-dup-${UNIQ}`);
    expect(dist?.status).toBe("PUBLICADA");
    expect(dist?.confirm_count).toBe(1); // nenhuma confirmação duplicada
  });

  it("falha do mock → backoff (attempts+nextRetryAt) → recuperação na retentativa", async () => {
    const { articleId, slug } = await makeArticle("retry");
    await seedDistribution(`dist-retry-${UNIQ}`, slug, `Fixture retry ${UNIQ}`);

    await enqueueDistributionJob(articleId, "conexao_post");
    await mockConfig({ failNext: 1 });

    await runPendingJobs(20);
    let job = await findJob(articleId);
    expect(job?.status).toBe("erro");
    expect(job?.attempts).toBe(1);
    expect(job?.nextRetryAt).toBeTruthy();
    expect((job!.nextRetryAt as Date).getTime()).toBeGreaterThan(Date.now());

    // Sem falha e com retry liberado (simula passagem do tempo do backoff):
    await mockConfig({ failNext: 0 });
    const db = getDb();
    await db!
      .update(distributionJobs)
      .set({ nextRetryAt: null })
      .where(and(eq(distributionJobs.articleId, articleId), eq(distributionJobs.channel, "conexao_post")));

    await runPendingJobs(20);
    job = await findJob(articleId);
    expect(job?.status).toBe("publicado");

    const state = await mockState();
    expect(state.distributions.find((d) => d.id === `dist-retry-${UNIQ}`)?.status).toBe("PUBLICADA");
  });

  it("falha isolada por destino: facebook falha, demais destinos publicam, distribuição PUBLICADA", async () => {
    const { articleId, slug } = await makeArticle("isol");
    await seedDistribution(`dist-isol-${UNIQ}`, slug, `Fixture isol ${UNIQ}`);
    await mockConfig({ failDestinations: ["facebook"] });

    await enqueueDistributionJob(articleId, "conexao_post");
    await runPendingJobs(20);

    const job = await findJob(articleId);
    expect(job?.status).toBe("publicado");

    const state = await mockState();
    const dist = state.distributions.find((d) => d.id === `dist-isol-${UNIQ}`);
    expect(dist?.status).toBe("PUBLICADA");
    expect(dist?.destinations.facebook?.status).toBe("erro");
    expect(dist?.destinations.facebook?.error).toContain("Falha simulada do destino");
    expect(dist?.destinations.instagram?.status).toBe("publicado");
    expect(dist?.destinations.telegram?.status).toBe("publicado");
    expect(dist?.destinations.whatsapp?.status).toBe("publicado");

    await mockConfig({ failDestinations: [] });
  });

  it("retentativas LIMITADAS: attempts ≥ 5 → dead letter, distribuição permanece ENVIADA", async () => {
    const { articleId, slug } = await makeArticle("dlq");
    await seedDistribution(`dist-dlq-${UNIQ}`, slug, `Fixture dlq ${UNIQ}`);

    await enqueueDistributionJob(articleId, "conexao_post");
    const db = getDb();
    await db!
      .update(distributionJobs)
      .set({ attempts: 5, status: "erro", nextRetryAt: null })
      .where(and(eq(distributionJobs.articleId, articleId), eq(distributionJobs.channel, "conexao_post")));

    await runPendingJobs(20);

    const job = await findJob(articleId);
    expect(job?.status).toBe("erro");
    expect(job?.error).toContain("Tentativas esgotadas");

    const state = await mockState();
    expect(state.distributions.find((d) => d.id === `dist-dlq-${UNIQ}`)?.status).toBe("ENVIADA");
  });

  it("sem distribuição vinculada → terminal honesto (nao_configurado, sem retry)", async () => {
    const { articleId } = await makeArticle("semd"); // sem seed no mock

    await enqueueDistributionJob(articleId, "conexao_post");
    await runPendingJobs(20);

    const job = await findJob(articleId);
    expect(job?.status).toBe("nao_configurado");
    expect(job?.error).toContain("Nenhuma distribuição do Conexão Post vinculada");
    expect(job?.nextRetryAt).toBeNull();
  });
});

/**
 * PRT 012 — testes da fila de adaptação (O04) e do CTR/métricas (F15).
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { StorageProvider } from "@/lib/providers/interfaces";
import { AdaptationQueue, jobIdempotencyKey } from "@/lib/ads/adaptation-queue";
import { ctrOf } from "@/lib/ads/metrics";

/** Storage fake em memória (mesmo contrato do provider real). */
class MemoryStorage implements StorageProvider {
  data = new Map<string, Buffer>();
  async put(key: string, body: Buffer, _ct: string) {
    this.data.set(key, body);
    return { key, url: `mem://${key}` };
  }
  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async exists(key: string) {
    return this.data.has(key);
  }
  async delete(key: string) {
    this.data.delete(key);
  }
}

const INPUT = {
  sourceKey: "ads/adaptacoes/originais/abc.gif",
  sourceHash: "hash-origem-123",
  targetFormatKey: "mobile-large",
};

describe("AdaptationQueue (O04) — fila persistente e idempotente", () => {
  it("enfileira e lista", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job, created } = await q.enqueue(INPUT);
    expect(created).toBe(true);
    expect(job.status).toBe("pendente");
    const list = await q.list();
    expect(list).toHaveLength(1);
  });

  it("idempotência: mesmo origem+alvo+params → mesmo job (sem duplicar)", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const a = await q.enqueue(INPUT);
    const b = await q.enqueue(INPUT);
    expect(b.created).toBe(false);
    expect(b.job.id).toBe(a.job.id);
    expect(await q.list()).toHaveLength(1);
  });

  it("params diferentes → job diferente", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const a = await q.enqueue(INPUT);
    const b = await q.enqueue({ ...INPUT, params: { background: "#fff" } });
    expect(b.created).toBe(true);
    expect(b.job.id).not.toBe(a.job.id);
    expect(a.job.idempotencyKey).not.toBe(b.job.idempotencyKey);
  });

  it("claim → complete com manifest; claim seguinte respeita a ordem", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const a = await q.enqueue(INPUT);
    const b = await q.enqueue({ ...INPUT, sourceHash: "outro" });
    const claimed = await q.claimNext();
    expect(claimed?.id).toBe(a.job.id);
    expect(claimed?.status).toBe("processando");
    await q.complete(a.job.id, "ads/adaptacoes/resultado/1.gif", { schema: "central/v1" });
    const done = await q.get(a.job.id);
    expect(done?.status).toBe("concluido");
    expect(done?.resultKey).toContain("resultado");
    expect(done?.manifest).toEqual({ schema: "central/v1" });
    const next = await q.claimNext();
    expect(next?.id).toBe(b.job.id);
  });

  it("falha com retry limitado: 2 falhas → pendente; 3ª → falha terminal", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job } = await q.enqueue(INPUT);
    await q.claimNext();
    await q.fail(job.id, "erro 1");
    let j = await q.get(job.id);
    expect(j?.status).toBe("pendente");
    expect(j?.attempts).toBe(1);
    await q.claimNext();
    await q.fail(job.id, "erro 2");
    await q.claimNext();
    await q.fail(job.id, "erro 3");
    j = await q.get(job.id);
    expect(j?.status).toBe("falha");
    expect(j?.attempts).toBe(3);
    expect(j?.lastError).toBe("erro 3");
    // retry manual reseta
    await q.retry(job.id);
    j = await q.get(job.id);
    expect(j?.status).toBe("pendente");
    expect(j?.attempts).toBe(0);
  });

  it("cancelamento remove da elegibilidade de claim e permite reenfileirar", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job } = await q.enqueue(INPUT);
    await q.cancel(job.id);
    expect(await q.claimNext()).toBeNull();
    const again = await q.enqueue(INPUT); // cancelado não bloqueia nova entrada
    expect(again.created).toBe(true);
  });

  it("chave de idempotência é estável e determinística", () => {
    const k1 = jobIdempotencyKey(INPUT);
    const k2 = jobIdempotencyKey({ ...INPUT });
    expect(k1).toBe(k2);
    expect(k1).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("ctrOf (F15) — sem divisão por zero e sem 100% arbitrário", () => {
  it("zero impressões → N/A (nunca 100%)", () => {
    expect(ctrOf(0, 0)).toBe("N/A");
    expect(ctrOf(0, 5)).toBe("N/A");
  });
  it("CTR calculado com 2 casas", () => {
    expect(ctrOf(100, 5)).toBe(5);
    expect(ctrOf(300, 1)).toBe(0.33);
    expect(ctrOf(1000, 1000)).toBe(100);
  });
  it("cliques não excedem impressões no cálculo (dado real)", () => {
    expect(ctrOf(10, 12)).toBe(120); // reporta o dado como está — não inventa correção
  });
});

describe("AdaptationQueue — resiliência (AD220/221/222)", () => {
  it("lease: claim define expiração; heartbeat renova; stats conta processando", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job } = await q.enqueue(INPUT);
    const claimed = await q.claimNext();
    expect(claimed?.claimExpiresAt).toBeTruthy();
    expect(new Date(claimed!.claimExpiresAt!).getTime()).toBeGreaterThan(Date.now());
    await q.heartbeat(job.id);
    const j = await q.get(job.id);
    expect(new Date(j!.claimExpiresAt!).getTime()).toBeGreaterThan(Date.now());
    const stats = await q.stats();
    expect(stats.processando).toBe(1);
    expect(stats.pendentes).toBe(0);
  });

  it("recuperação de worker interrompido: claim expirado volta a pendente e é reivindicável", async () => {
    // simula interrupção expirando o lease diretamente no registro persistido
    const storage = new MemoryStorage();
    const qq = new AdaptationQueue(storage);
    const { job: j1 } = await qq.enqueue(INPUT);
    await qq.claimNext();
    const jobFile = await storage.get(`ads/adaptacoes/fila/${j1.id}.json`);
    const parsed = JSON.parse(jobFile!.toString("utf8"));
    parsed.claimExpiresAt = new Date(Date.now() - 1000).toISOString();
    await storage.put(`ads/adaptacoes/fila/${j1.id}.json`, Buffer.from(JSON.stringify(parsed)), "application/json");
    const recovered = await qq.claimNext();
    expect(recovered?.id).toBe(j1.id);
    expect(recovered?.status).toBe("processando");
    expect(new Date(recovered!.claimExpiresAt!).getTime()).toBeGreaterThan(Date.now());
  });

  it("dois claims do mesmo job: segundo runner não recebe o job com lease válido", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job } = await q.enqueue(INPUT);
    const first = await q.claimNext();
    const second = await q.claimNext();
    expect(first?.id).toBe(job.id);
    expect(second).toBeNull(); // nada pendente enquanto o lease vale
  });

  it("histórico de tentativas é registrado nas falhas", async () => {
    const q = new AdaptationQueue(new MemoryStorage());
    const { job } = await q.enqueue(INPUT);
    await q.claimNext();
    await q.fail(job.id, "erro A");
    const j = await q.get(job.id);
    expect(j?.attemptHistory).toHaveLength(1);
    expect(j?.attemptHistory[0].error).toBe("erro A");
  });

  it("interrompidos: processando sem heartbeat há muito tempo aparece em stats", async () => {
    const storage = new MemoryStorage();
    const q = new AdaptationQueue(storage);
    const { job } = await q.enqueue(INPUT);
    await q.claimNext();
    const jobFile = await storage.get(`ads/adaptacoes/fila/${job.id}.json`);
    const parsed = JSON.parse(jobFile!.toString("utf8"));
    parsed.lastHeartbeatAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    await storage.put(`ads/adaptacoes/fila/${job.id}.json`, Buffer.from(JSON.stringify(parsed)), "application/json");
    const stats = await q.stats();
    expect(stats.interrompidos).toBe(1);
  });
});

describe("AD205/AD206 — exclusão lógica de tráfego sintético (integração com banco dev)", () => {
  const hasDb = Boolean(process.env.DATABASE_URL);
  (hasDb ? it : it.skip)("relatório comercial exclui teste/sintético e reporta não classificados", async () => {
    const { getDb } = await import("@/lib/db");
    const { adEvents } = await import("@/lib/db/schema/business");
    const { getAdMetrics, NON_COMMERCIAL_CLASSES } = await import("@/lib/ads/metrics");
    const db = getDb();
    expect(db).toBeTruthy();
    const sufix = `tc-${Date.now().toString(36)}`;
    await db!.insert(adEvents).values([
      { eventType: "impression", slotCode: sufix, page: "teste-metricas", trafficClass: "visitante" },
      { eventType: "impression", slotCode: sufix, page: "teste-metricas", trafficClass: "teste" },
      { eventType: "impression", slotCode: sufix, page: "teste-metricas", trafficClass: "sintetico" },
      { eventType: "impression", slotCode: sufix, page: "teste-metricas", trafficClass: "nao_classificado" },
      { eventType: "click", slotCode: sufix, page: "teste-metricas", trafficClass: "visitante" },
    ]);
    const comercial = await getAdMetrics({ slotCode: sufix }, { comercial: true });
    expect(comercial.impressions).toBe(2); // visitante + nao_classificado
    expect(comercial.clicks).toBe(1);
    expect(comercial.excludedEvents).toBe(2); // teste + sintetico
    expect(comercial.unclassifiedEvents).toBe(1); // nao_classificado reportado à parte
    expect(NON_COMMERCIAL_CLASSES).toContain("teste");
    const bruto = await getAdMetrics({ slotCode: sufix }, { comercial: false });
    expect(bruto.impressions).toBe(4); // tudo preservado
    expect(bruto.excludedEvents).toBe(0);
    // limpeza do fixture
    await db!.delete(adEvents).where(eq(adEvents.slotCode, sufix));
  });
});

describe("AD210/AD211/AD213 — inteligência comercial", () => {
  const hasDb = Boolean(process.env.DATABASE_URL);
  (hasDb ? it : it.skip)("comparePeriods: base anterior inexistente → delta N/A (nunca crescimento artificial)", async () => {
    const { comparePeriods } = await import("@/lib/ads/intelligence");
    const { getDb } = await import("@/lib/db");
    const { adEvents } = await import("@/lib/db/schema/business");
    const db = getDb();
    const sufix = `cmp-${Date.now().toString(36)}`;
    await db!.insert(adEvents).values([
      { eventType: "impression", slotCode: sufix, page: "teste-cmp", trafficClass: "visitante" },
      { eventType: "impression", slotCode: sufix, page: "teste-cmp", trafficClass: "visitante" },
    ]);
    const cmp = await comparePeriods(new Date(), 7, { slotCode: sufix });
    expect(cmp.current.impressions).toBe(2);
    expect(cmp.previous.impressions).toBe(0);
    expect(cmp.impressionsDelta).toBe("N/A"); // base zero → N/A, nunca % infinito
    await db!.delete(adEvents).where(eq(adEvents.slotCode, sufix));
  });

  (hasDb ? it : it.skip)("territorialPerformance agrega por cidade real dos eventos", async () => {
    const { territorialPerformance } = await import("@/lib/ads/intelligence");
    const { getDb } = await import("@/lib/db");
    const { adEvents } = await import("@/lib/db/schema/business");
    const db = getDb();
    const sufix = `ter-${Date.now().toString(36)}`;
    await db!.insert(adEvents).values([
      { eventType: "impression", slotCode: sufix, page: "teste-ter", city: "Cotia", trafficClass: "visitante" },
      { eventType: "click", slotCode: sufix, page: "teste-ter", city: "Cotia", trafficClass: "visitante" },
      { eventType: "impression", slotCode: sufix, page: "teste-ter", city: null, trafficClass: "visitante" },
    ]);
    const { rows } = await territorialPerformance(new Date(Date.now() - 3600_000));
    const cotia = rows.find((r) => r.city === "Cotia");
    expect(cotia?.impressions).toBe(1);
    expect(cotia?.clicks).toBe(1);
    expect(cotia?.ctr).toBe(100);
    await db!.delete(adEvents).where(eq(adEvents.slotCode, sufix));
  });

  (hasDb ? it : it.skip)("commercializableInventory: semântica consistente em todos os slots", async () => {
    const { commercializableInventory } = await import("@/lib/ads/intelligence");
    const { rows } = await commercializableInventory();
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      // invariante: disponível ⇔ ativo E sem campanha não-institucional
      // (preenchimento institucional NÃO bloqueia comercialização)
      expect(r.comercial).toBeGreaterThanOrEqual(0);
      expect(r.institucional).toBeGreaterThanOrEqual(0);
      if (r.comercial > 0) expect(r.disponivel).toBe(false);
    }
  });
});

describe("O13 — newsletter (reuso da estrutura existente)", () => {
  const hasDb = Boolean(process.env.DATABASE_URL);
  (hasDb ? it : it.skip)("inscrição → confirmação (double opt-in) → descadastro; dedup por e-mail", async () => {
    const { subscribeNewsletter, confirmNewsletter, unsubscribeNewsletter, newsletterStats } = await import("@/lib/network/newsletter");
    const { getDb } = await import("@/lib/db");
    const { newsletterSubscribers } = await import("@/lib/db/schema/community");
    const db = getDb();
    const email = `news-${Date.now().toString(36)}@teste.com`;
    // 1) inscrição válida gera token
    const r1 = await subscribeNewsletter({ email, city: "Cotia" });
    expect(r1.ok).toBe(true);
    expect(r1.confirmToken).toMatch(/^[0-9a-f]{48}$/);
    // 2) sem confirmar, stats mostra pendente
    let stats = await newsletterStats();
    expect(stats.pendentes).toBeGreaterThanOrEqual(1);
    // 3) confirmar com token válido
    const c = await confirmNewsletter(r1.confirmToken!);
    expect(c.ok).toBe(true);
    // 4) duplicado agora é "ja_cadastrado"
    const r2 = await subscribeNewsletter({ email, city: "Cotia" });
    expect(r2.ok).toBe(false);
    expect(r2.reason).toBe("ja_cadastrado");
    // 5) descadastro pelo token UUID do registro
    const rec = await db!.query.newsletterSubscribers.findFirst({ where: eq(newsletterSubscribers.email, email) });
    expect(rec).toBeTruthy();
    const u = await unsubscribeNewsletter(rec!.unsubscribeToken);
    expect(u.ok).toBe(true);
    // 6) re-inscrição após descadastro reutiliza registro (dedup)
    const r3 = await subscribeNewsletter({ email, city: "Cotia" });
    expect(r3.ok).toBe(true);
    const rec2 = await db!.query.newsletterSubscribers.findFirst({ where: eq(newsletterSubscribers.email, email) });
    expect(rec2?.status).toBe("pendente_confirmacao");
    // limpeza
    await db!.delete(newsletterSubscribers).where(eq(newsletterSubscribers.email, email));
  });

  (hasDb ? it : it.skip)("e-mail inválido e token inválido são recusados", async () => {
    const { subscribeNewsletter, confirmNewsletter } = await import("@/lib/network/newsletter");
    expect((await subscribeNewsletter({ email: "nao-e-email" })).ok).toBe(false);
    expect((await confirmNewsletter("token-falso")).ok).toBe(false);
  });
});

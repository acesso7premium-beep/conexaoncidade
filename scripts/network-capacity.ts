/**
 * NETWORK FASE C — Teste de capacidade controlado (§41).
 * AMBIENTE ISOLADO (banco DEV sintético) — NUNCA produção.
 * Cenários: 100/1.000/10.000 jornalistas sintéticos; distribuição de um
 * release a 1.000 e 10.000 destinatários. Mede tempos reais do ambiente.
 * Não declara capacidade nacional de produção (dados sintéticos locais).
 */
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema/community";
import { journalists } from "@/lib/db/schema/network";
import { pressReleases, releaseRecipients } from "@/lib/db/schema/journalistic";
import { seedNetworkLab } from "@/lib/network/seed-lab";
import { seedJournalisticLab } from "@/lib/network/seed-journalistic";
import { eq, sql } from "drizzle-orm";

async function timeIt<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  const out = await fn();
  const dt = performance.now() - t0;
  console.log(`${label}: ${dt.toFixed(0)} ms`);
  return out;
}

async function main() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL ausente");
  await seedNetworkLab();
  await seedJournalisticLab();

  const release = await db.query.pressReleases.findFirst({
    where: eq(pressReleases.title, "[TESTE] Campanha de vacinação contra a gripe em Cotia"),
  });
  if (!release) throw new Error("release do seed ausente");
  await db.update(pressReleases).set({ status: "aprovado" }).where(eq(pressReleases.id, release.id));
  await db.delete(releaseRecipients).where(eq(releaseRecipients.releaseId, release.id));

  const cenarios = [100, 1000, 10000];
  for (const n of cenarios) {
    console.log(`\n=== ${n} jornalistas sintéticos ===`);
    const batch = Array.from({ length: n }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      email: `cap-${n}-${i}@exemplo.test`,
    }));
    await timeIt(`insert ${n} users (bulk)`, async () => {
      await db
        .insert(users)
        .values(
          batch.map((u, i) => ({
            id: u.id,
            email: u.email,
            name: `Cap Sintético ${i}`,
            role: "leitor",
            passwordHash: null,
          }))
        )
        .onConflictDoNothing();
    });
    await timeIt(`insert ${n} journalists (bulk)`, async () => {
      await db
        .insert(journalists)
        .values(batch.map((u) => ({ userId: u.id, nomeProfissional: "Cap Sintético", status: "verificado" as const })))
        .onConflictDoNothing();
    });
    const ids = batch.map((u) => u.id);
    await timeIt(`distribuir release a ${n} destinatários (bulk)`, async () => {
      await db.insert(releaseRecipients).values(
        ids.map((uid) => ({
          releaseId: release.id,
          recipientKind: "jornalista" as const,
          recipientId: uid,
          channel: "painel" as const,
          status: "pendente" as const,
        }))
      );
    });
    const countRes = await db
      .select({ n: sql<number>`count(*)` })
      .from(releaseRecipients)
      .where(eq(releaseRecipients.releaseId, release.id));
    console.log(`destinatários registrados: ${countRes[0]?.n ?? 0}`);
    await timeIt(`query inbox (1 jornalista)`, async () => {
      await db.select().from(releaseRecipients).where(eq(releaseRecipients.releaseId, release.id)).limit(20);
    });
    // Limpeza para o próximo cenário (banco descartável — manter enxuto):
    await db.delete(releaseRecipients).where(eq(releaseRecipients.releaseId, release.id));
  }
  console.log("\nCAPACIDADE OK — ambiente isolado; medições locais sintéticas.");
}

if (process.argv[1]?.endsWith("capacity.ts")) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("FALHA:", err);
      process.exit(1);
    });
}

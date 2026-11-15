/**
 * AUDITORIA DE DATAS (PADRÃO §6 — a data original é imutável).
 * Para cada artigo publicado com URL original, busca a página e compara a
 * data editorial extraída (article:published_time / time[datetime]) com a
 * armazenada. Divergência > 1h → corrige original_published_at.
 * A data de entrada no portal (published_at) NUNCA muda.
 * Uso: npx tsx backfill-datas.ts [--limit N]
 */
import { and, eq, isNotNull } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { extractFromHtml } from "@/lib/noticias-ai/extract";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const limitIdx = process.argv.indexOf("--limit");
  const limit = limitIdx >= 0 ? parseInt(process.argv[limitIdx + 1], 10) || null : null;

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const rows = await db.query.articles.findMany({
    where: and(eq(articles.status, "publicada"), isNotNull(articles.originalUrl)),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
    ...(limit ? { limit } : {}),
  });

  let corrigidos = 0, conferidos = 0, falhas = 0;

  for (const a of rows) {
    try {
      const html = await fetchPageSafe(a.originalUrl!);
      const ex = extractFromHtml(html, a.originalUrl!);
      conferidos += 1;
      if (ex.originalPublishedAt && a.originalPublishedAt) {
        const fonte = new Date(ex.originalPublishedAt).getTime();
        const armazenada = new Date(a.originalPublishedAt).getTime();
        if (Math.abs(fonte - armazenada) > 3_600_000) {
          await db
            .update(articles)
            .set({ originalPublishedAt: new Date(fonte), updatedAt: new Date() })
            .where(eq(articles.id, a.id));
          corrigidos += 1;
          console.log(
            `↻ ${a.title.slice(0, 55)} — ${a.originalPublishedAt.toISOString().slice(0, 10)} → ${ex.originalPublishedAt.slice(0, 10)}`
          );
        }
      }
    } catch {
      falhas += 1;
    }
    await sleep(800);
  }

  console.log(`RESUMO DATAS: ${conferidos} conferidos · ${corrigidos} corrigidos · ${falhas} falhas de busca`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

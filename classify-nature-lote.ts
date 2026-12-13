/**
 * CLASSIFICAÇÃO EM LOTE — NATUREZA EDITORIAL (PRT 015 · MÓDULO B)
 * =====================================================================
 * DRY-RUN: percorre as matérias existentes (nature NULL) e executa o
 * classificador SEM gravar nada no banco. Produz relatório JSON + resumo
 * com CONTAGENS REAIS — nenhuma estatística histórica é alterada.
 *
 * Uso:  npx tsx classify-nature-lote.ts [caminho-saida.json]
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { classifyNature, type EditorialNature } from "@/lib/editorial/classify-nature";
import { isNull, sql } from "drizzle-orm";
import { articles } from "@/lib/db/schema/editorial";
import { writeFileSync } from "node:fs";

interface Row {
  nature: EditorialNature;
  confidence: number;
  reason: string;
  title: string;
  slug: string;
  status: string;
}

async function main() {
  const db = getDb();
  if (!db) {
    console.error("Banco indisponível.");
    process.exit(1);
  }

  const rows = await db.query.articles.findMany({
    where: isNull(articles.nature),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
  });

  const classified: Row[] = [];
  const counts: Record<EditorialNature, number> = {
    noticia_jornalistica: 0,
    publicacao_administrativa: 0,
    oportunidade: 0,
    revisao_editorial: 0,
  };

  for (const a of rows) {
    const r = classifyNature({
      title: a.title,
      content: a.content ?? null,
      sourceName: a.fonte ?? null,
      url: a.originalUrl ?? null,
    });
    counts[r.nature] += 1;
    classified.push({
      nature: r.nature,
      confidence: Math.round(r.confidence * 100) / 100,
      reason: r.reason,
      title: a.title,
      slug: a.slug,
      status: a.status,
    });
  }

  const summary = {
    geradoEm: new Date().toISOString(),
    escopo: "DRY-RUN — nenhuma gravação realizada",
    totalClassificados: rows.length,
    porNatureza: counts,
    altaConfianca: classified.filter((c) => c.confidence >= 0.8).length,
  };

  const outPath = process.argv[2] ?? "classificacao-natureza-relatorio.json";
  writeFileSync(outPath, JSON.stringify({ summary, items: classified }, null, 2));

  console.log(`TOTAL ANALISADO: ${rows.length}`);
  for (const [nature, n] of Object.entries(counts)) {
    console.log(`  ${nature.padEnd(26)} ${n}`);
  }
  console.log(`  confiança >= 0.8: ${summary.altaConfianca}`);
  console.log(`RELATÓRIO: ${outPath}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

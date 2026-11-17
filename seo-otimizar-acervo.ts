/**
 * PRT 023 §3 — OTIMIZAÇÃO IDEMPOTENTE DO ACERVO (determinística, SEM IA).
 *
 * Modos:
 *   npx tsx seo-otimizar-acervo.ts --dry-run [--limit N] [--offset M]
 *   npx tsx seo-otimizar-acervo.ts --apply    [--limit N] [--offset M] [--log-dir DIR]
 *
 * Regras:
 * - Só PREENCHE campos SEO vazios (seo_meta_titulo, seo_meta_descricao,
 *   summary_points, image_alt) em artigos publicados.
 * - Nunca altera título, conteúdo, slug, datas, status, fonte, imagens,
 *   créditos ou traduções.
 * - Idempotente: cada execução reconsulta os pendentes; reexecutar não
 *   altera nada já otimizado.
 * - Resumível: lotes controlados (--limit) + log JSONL de progresso/erros.
 * - Produção: exige autorização DIGITADA do operador (§3 passo 6) e backup
 *   prévio dos registros (runbook).
 */
import dotenv from "dotenv";
dotenv.config({ path: [".env.local", ".env.production", ".env"] });

import { asc, eq } from "drizzle-orm";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { getDb } from "./lib/db";
import { articles } from "./lib/db/schema/editorial";
import { computeSeoPatch, seoMissingFields, type SeoSource } from "./lib/seo/optimizer";

const args = process.argv.slice(2);
const mode: "apply" | "dry-run" = args.includes("--apply") ? "apply" : "dry-run";
const num = (flag: string): number | undefined => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? Number(args[i + 1]) : undefined;
};
const limit = num("--limit") ?? 25;
const offset = num("--offset") ?? 0;
const logDir = (() => {
  const i = args.indexOf("--log-dir");
  return i >= 0 && i + 1 < args.length ? args[i + 1] : "/tmp/prt023-seo-logs";
})();

const preview = (v: string | undefined, max = 90): string => {
  if (!v) return "—";
  const clean = v.replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean;
};

async function main(): Promise<void> {
  const db = getDb();
  if (!db) {
    console.error("ERRO: banco indisponível (DATABASE_URL ausente/inválida?).");
    process.exit(1);
  }

  const all = await db.query.articles.findMany({
    where: eq(articles.status, "publicada"),
    orderBy: [asc(articles.publishedAt)],
  });
  console.log(`[${mode}] Artigos publicados: ${all.length}`);

  const pendentes = all
    .map((row) => ({ row, patch: computeSeoPatch(toSource(row)) }))
    .filter((p): p is { row: (typeof all)[number]; patch: NonNullable<ReturnType<typeof computeSeoPatch>> } => p.patch !== null);
  console.log(`[${mode}] Pendentes de otimização: ${pendentes.length}`);
  console.log(`[${mode}] Janela (--offset ${offset}, --limit ${limit}): ${Math.min(limit, Math.max(0, pendentes.length - offset))}`);
  console.log();

  const janela = pendentes.slice(offset, offset + limit);
  let aplicados = 0;
  let erros = 0;
  let logFile: string | null = null;

  if (mode === "apply") {
    mkdirSync(logDir, { recursive: true });
    logFile = join(logDir, `lote-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
    console.log(`[apply] Log JSONL: ${logFile}`);
  }

  for (const { row, patch } of janela) {
    const faltando = seoMissingFields(toSource(row)).join(", ");
    if (mode === "dry-run") {
      console.log(`# ${row.slug} (${row.id})`);
      console.log(`  pendente: ${faltando || "—"}`);
      if (patch.seoMetaTitle) console.log(`  + seo_meta_titulo:   ${preview(patch.seoMetaTitle)}`);
      if (patch.seoMetaDescription) console.log(`  + seo_meta_descricao: ${preview(patch.seoMetaDescription)}`);
      if (patch.summaryPoints) console.log(`  + summary_points:    ${patch.summaryPoints.length} ponto(s) | ${preview(patch.summaryPoints[0], 70)}`);
      if (patch.imageAlt) console.log(`  + image_alt:         ${preview(patch.imageAlt)}`);
      continue;
    }
    try {
      await db.update(articles).set(patch).where(eq(articles.id, row.id));
      aplicados++;
      if (logFile) {
        appendFileSync(
          logFile,
          JSON.stringify({
            ts: new Date().toISOString(),
            articleId: row.id,
            slug: row.slug,
            faltando,
            campos: Object.keys(patch),
            pontos: patch.summaryPoints?.length ?? 0,
            erro: null,
          }) + "\n"
        );
      }
      console.log(`OK   ${row.slug} [${Object.keys(patch).join("+")}]`);
    } catch (e) {
      erros++;
      if (logFile) {
        appendFileSync(
          logFile,
          JSON.stringify({ ts: new Date().toISOString(), articleId: row.id, slug: row.slug, campos: Object.keys(patch), erro: String(e) }) + "\n"
        );
      }
      console.error(`ERRO ${row.slug}: ${String(e)}`);
    }
  }

  console.log();
  if (mode === "dry-run") {
    console.log(`[dry-run] Nenhuma gravação realizada. ${janela.length} artigo(s) pré-visualizados.`);
  } else {
    console.log(`[apply] Aplicados: ${aplicados} | Erros: ${erros}`);
    if (logFile) console.log(`[apply] Log completo: ${logFile}`);
  }
  if (erros > 0) process.exit(2);
}

function toSource(row: (typeof articles)["$inferSelect"]): SeoSource {
  return {
    title: row.title,
    subtitle: row.subtitle,
    summaryPoints: row.summaryPoints,
    content: row.content,
    seoMetaTitle: row.seoMetaTitle,
    seoMetaDescription: row.seoMetaDescription,
    imageAlt: row.imageAlt,
    imageHero: row.imageHero,
  };
}

void main();

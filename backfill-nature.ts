/**
 * BACKFILL DE NATUREZA EDITORIAL (PRT 019 · MÓDULO C)
 * =====================================================================
 * As matérias existentes foram importadas ANTES do MÓDULO B e estão com
 * nature = NULL — o filtro do feed público (queryArticles) preserva NULL
 * e, portanto, NÃO as alcança: é por isso que os editais 07/08/09-2026
 * continuam na manchete mesmo com o gate ativo para itens novos.
 *
 * Este script preenche a classificação das matérias históricas de forma
 * NÃO DESTRUTIVA e auditável:
 *   · nature/nature_reason preenchidos pelo classificador determinístico;
 *   · publicações administrativas com destaque automático (featured/home/
 *     urgent) têm o destaque revertido para "none";
 *   · registros do Conexão Agora (live_updates) que apontam para
 *     publicações administrativas são DESATIVADOS (is_active=false) —
 *     nada é apagado;
 *   · cada alteração grava linha em audit_logs e linha no SNAPSHOT JSONL
 *     (permitindo reversão exata com --rollback);
 *   · idempotente: WHERE nature IS NULL — re-execução pula o que já foi
 *     classificado.
 *
 * Modos:
 *   npx tsx backfill-nature.ts                        → DRY-RUN (relatório
 *        JSON + previsão de correções, SEM gravar nada)
 *   npx tsx backfill-nature.ts --apply                → grava (trilha
 *        audit_logs + snapshot JSONL para rollback)
 *   npx tsx backfill-nature.ts --rollback <snapshot>  → reverte APENAS o
 *        que não foi alterado por humanos desde o backfill
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  articles as articlesTable,
  auditLogs,
  liveUpdates,
} from "@/lib/db/schema/editorial";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { classifyNature, type EditorialNature } from "@/lib/editorial/classify-nature";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ACTION_ARTICLE = "nature_backfill";
const ACTION_LIVE = "nature_backfill_live";
const ACTION_ARTICLE_ROLLBACK = "nature_backfill_rollback";
const ACTION_LIVE_ROLLBACK = "nature_backfill_live_rollback";

interface ArticleSnapshotLine {
  kind: "article";
  articleId: string;
  slug: string;
  title: string;
  before: { nature: EditorialNature | null; natureReason: string | null; destaque: string };
  after: { nature: EditorialNature; natureReason: string; destaque: string };
  confidence: number;
  reason: string;
  at: string;
}

interface LiveSnapshotLine {
  kind: "live";
  liveId: string;
  url: string;
  articleId: string;
  before: { isActive: boolean };
  after: { isActive: boolean };
  at: string;
}

type SnapshotLine = ArticleSnapshotLine | LiveSnapshotLine;

const DESTAQUE_AUTO = new Set(["featured", "home", "urgent"]);

function slugFromLiveUrl(url: string): string | null {
  const m = /^\/noticia\/([^/?#]+)\/?$/.exec(url.trim());
  return m ? m[1] : null;
}

function summary(counts: Record<EditorialNature, number>): string {
  return Object.entries(counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
}

async function main() {
  const args = process.argv.slice(2);
  const mode: "dry" | "apply" | "rollback" = args.includes("--rollback")
    ? "rollback"
    : args.includes("--apply")
      ? "apply"
      : "dry";
  const rollbackIdx = args.indexOf("--rollback");
  const snapshotPath =
    mode === "rollback" && rollbackIdx >= 0 ? args[rollbackIdx + 1] : null;
  if (mode === "rollback" && !snapshotPath) {
    console.error("Uso: npx tsx backfill-nature.ts --rollback <snapshot.jsonl>");
    process.exit(1);
  }

  const db = getDb();
  if (!db) {
    console.error("Banco indisponível.");
    process.exit(1);
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = "drizzle";
  const reportPath = join(outDir, `backfill-nature-report-${ts}.json`);
  const newSnapshotPath = join(outDir, `backfill-nature-snapshot-${ts}.jsonl`);
  mkdirSync(outDir, { recursive: true });

  // ─────────────────────────── ROLLBACK ───────────────────────────
  if (mode === "rollback") {
    const lines = readFileSync(snapshotPath!, "utf-8")
      .split("\n")
      .filter(Boolean)
      .map((l: string) => JSON.parse(l) as SnapshotLine);
    const actor = await getSystemActor();
    let revertidas = 0;
    let puladas = 0;
    for (const line of lines) {
      if (line.kind === "article") {
        const row = await db.query.articles.findFirst({
          where: eq(articlesTable.id, line.articleId),
        });
        if (!row) {
          console.log(`⚠ ARTIGO NÃO EXISTE MAIS — ${line.slug}`);
          puladas += 1;
          continue;
        }
        const untouched =
          row.nature === line.after.nature && row.destaque === line.after.destaque;
        if (!untouched) {
          console.log(`⚠ PULADO (alterado desde o backfill) — ${line.slug}`);
          puladas += 1;
          continue;
        }
        await db
          .update(articlesTable)
          .set({
            nature: line.before.nature ?? null,
            natureReason: line.before.natureReason ?? null,
            destaque: line.before.destaque as "none" | "home" | "featured" | "urgent",
          })
          .where(eq(articlesTable.id, line.articleId));
        await db.insert(auditLogs).values({
          actorId: actor.actorId,
          action: ACTION_ARTICLE_ROLLBACK,
          entityType: "article",
          entityId: line.articleId,
          details: { snapshot: snapshotPath, restored: line.before },
        });
        revertidas += 1;
        console.log(`↩ REVERTIDO — ${line.slug}`);
      } else {
        const row = await db.query.liveUpdates.findFirst({
          where: eq(liveUpdates.id, line.liveId),
        });
        if (!row) {
          puladas += 1;
          continue;
        }
        if (row.isActive !== line.after.isActive) {
          console.log(`⚠ LIVE PULADO (alterado desde o backfill) — ${line.url}`);
          puladas += 1;
          continue;
        }
        await db
          .update(liveUpdates)
          .set({ isActive: line.before.isActive })
          .where(eq(liveUpdates.id, line.liveId));
        await db.insert(auditLogs).values({
          actorId: actor.actorId,
          action: ACTION_LIVE_ROLLBACK,
          entityType: "live_update",
          entityId: line.liveId,
          details: { snapshot: snapshotPath, restored: line.before },
        });
        revertidas += 1;
      }
    }
    console.log(`ROLLBACK CONCLUÍDO: ${revertidas} revertidas · ${puladas} puladas (não sobrescritas)`);
    process.exit(0);
  }

  // ─────────────────── CLASSIFICAÇÃO (DRY + APPLY) ───────────────────
  const rows = await db.query.articles.findMany({
    where: isNull(articlesTable.nature),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
  });

  const counts: Record<EditorialNature, number> = {
    noticia_jornalistica: 0,
    publicacao_administrativa: 0,
    oportunidade: 0,
    revisao_editorial: 0,
  };
  const classified = rows.map((a) => {
    const r = classifyNature({
      title: a.title,
      content: a.content ?? null,
      sourceName: a.fonte ?? null,
      url: a.originalUrl ?? null,
    });
    counts[r.nature] += 1;
    return {
      articleId: a.id,
      slug: a.slug,
      title: a.title,
      status: a.status,
      destaqueAtual: a.destaque,
      nature: r.nature,
      natureReason: r.reason,
      confidence: Math.round(r.confidence * 100) / 100,
      /** Correção prevista: admin com destaque automático → none. */
      resetDestaque: r.nature === "publicacao_administrativa" && DESTAQUE_AUTO.has(a.destaque),
    };
  });

  // Previsão de live_updates a desativar (urls apontando para admin)
  const activeLives = await db.query.liveUpdates.findMany({
    where: sql`${liveUpdates.url} LIKE '/noticia/%' AND ${liveUpdates.isActive} = true`,
  });
  const adminSlugs = new Set(
    classified.filter((c) => c.nature === "publicacao_administrativa").map((c) => c.slug)
  );
  const livesParaDesativar = activeLives.filter((l) => {
    const slug = slugFromLiveUrl(l.url ?? "");
    return slug !== null && adminSlugs.has(slug);
  });

  const report = {
    geradoEm: new Date().toISOString(),
    escopo: mode === "dry" ? "DRY-RUN — nenhuma gravação realizada" : "APPLY — gravação com trilha de auditoria",
    banco: "DATABASE_URL (sem valor exposto)",
    totalClassificados: rows.length,
    porNatureza: counts,
    altaConfianca: classified.filter((c) => c.confidence >= 0.8).length,
    destaquesResetsPrevistos: classified.filter((c) => c.resetDestaque).length,
    livesDesativacoesPrevistas: livesParaDesativar.length,
    itens: classified,
    lives: livesParaDesativar.map((l) => ({
      liveId: l.id,
      url: l.url,
      titulo: l.title,
    })),
  };
  writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log(`MODO: ${mode === "dry" ? "DRY-RUN" : "APPLY"}`);
  console.log(`TOTAL CLASSIFICADO: ${rows.length}`);
  console.log(`  ${summary(counts)}`);
  console.log(`  confiança >= 0.8: ${report.altaConfianca}`);
  console.log(`DESTAQUES A RESETAR (admin com destaque automático): ${report.destaquesResetsPrevistos}`);
  console.log(`LIVE_UPDATES A DESATIVAR (Conexão Agora → admin): ${report.livesDesativacoesPrevistas}`);
  console.log(`RELATÓRIO: ${reportPath}`);

  if (mode === "dry") {
    process.exit(0);
  }

  // ─────────────────────────── APPLY ───────────────────────────
  const actor = await getSystemActor();
  let gravados = 0;
  let resets = 0;
  let livesDesativados = 0;

  for (const c of classified) {
    const before = {
      nature: null as EditorialNature | null,
      natureReason: null as string | null,
      destaque: c.destaqueAtual as string,
    };
    const afterDestaque = c.resetDestaque ? "none" : c.destaqueAtual;
    await db
      .update(articlesTable)
      .set({
        nature: c.nature,
        natureReason: c.natureReason,
        ...(c.resetDestaque ? { destaque: "none" as const } : {}),
      })
      .where(eq(articlesTable.id, c.articleId));
    await db.insert(auditLogs).values({
      actorId: actor.actorId,
      action: ACTION_ARTICLE,
      entityType: "article",
      entityId: c.articleId,
      details: {
        before,
        after: { nature: c.nature, natureReason: c.natureReason, destaque: afterDestaque },
        confidence: c.confidence,
        reason: c.natureReason,
        script: "backfill-nature",
      },
    });
    appendFileSync(
      newSnapshotPath,
      JSON.stringify({
        kind: "article",
        articleId: c.articleId,
        slug: c.slug,
        title: c.title,
        before,
        after: { nature: c.nature, natureReason: c.natureReason, destaque: afterDestaque },
        confidence: c.confidence,
        reason: c.natureReason,
        at: new Date().toISOString(),
      } satisfies ArticleSnapshotLine) + "\n"
    );
    gravados += 1;
    if (c.resetDestaque) resets += 1;
  }

  for (const l of livesParaDesativar) {
    const liveSlug = slugFromLiveUrl(l.url ?? "") ?? "";
    await db
      .update(liveUpdates)
      .set({ isActive: false })
      .where(eq(liveUpdates.id, l.id));
    await db.insert(auditLogs).values({
      actorId: actor.actorId,
      action: ACTION_LIVE,
      entityType: "live_update",
      entityId: l.id,
      details: {
        url: l.url,
        before: { isActive: true },
        after: { isActive: false },
        motivo: "aponta para publicação administrativa (PRT 019 · MÓDULO C)",
        script: "backfill-nature",
      },
    });
    appendFileSync(
      newSnapshotPath,
      JSON.stringify({
        kind: "live",
        liveId: l.id,
        url: l.url ?? "",
        articleId: liveSlug,
        before: { isActive: true },
        after: { isActive: false },
        at: new Date().toISOString(),
      } satisfies LiveSnapshotLine) + "\n"
    );
    livesDesativados += 1;
  }

  console.log(`APPLY CONCLUÍDO: ${gravados} naturezas gravadas · ${resets} destaques resetados · ${livesDesativados} live_updates desativados`);
  console.log(`SNAPSHOT (rollback): ${newSnapshotPath}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

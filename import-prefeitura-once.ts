/**
 * IMPORTADOR CONTÍNUO — Prefeitura de Cotia (fonte oficial).
 * Processa TODAS as detecções pendentes do Radar da fonte Prefeitura de
 * Cotia: auditoria editorial → dedup → rascunho → publica APENAS o que
 * passou sem erro crítico (o resto fica na fila para revisão humana).
 * Seguro re-executar (itens importados são pulados; dedup por URL/título).
 * Agendado no cron da VPS a cada 30 min.
 * Uso: npx tsx import-prefeitura-once.ts (na raiz do portal-novo)
 *
 * 21/09/2026 — adições:
 *  - Destaque automático: garante hero da home (featured) e secundárias (home)
 *    preenchidos após cada publicação (padrão: none/home/featured/urgent).
 *  - Conexão Agora: cada publicação também gera um registro em live_updates.
 * 16/11/2026 — PRT 019 · MÓDULO C:
 *  - Destaque automático e Conexão Agora passam pelo GATE DE NATUREZA
 *    (lib/editorial/destaque.ts): somente notícia jornalística recebe
 *    destaque/live_update. Publicações administrativas (editais,
 *    chamamentos, licitações…) nunca entram nos feeds jornalísticos.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles, radarItems, sources } from "@/lib/db/schema/editorial";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { applyAutoHighlight } from "@/lib/editorial/destaque";
import { importRadarItem } from "@/lib/radar/import";
import { transitionArticle } from "@/lib/services/article-service";

const COTIA_CITY_ID = "0da7f5dc-df70-4fd1-ad6a-60c5a94f3577";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const source = await db.query.sources.findFirst({
    where: eq(sources.url, "https://cotia.sp.gov.br/feed/"),
  });
  if (!source) {
    console.log("Fonte Prefeitura de Cotia não cadastrada.");
    process.exit(0);
  }

  const actor = await getSystemActor();
  const items = await db.query.radarItems.findMany({
    where: and(
      eq(radarItems.sourceId, source.id),
      inArray(radarItems.status, ["novo", "analisando"])
    ),
    orderBy: [asc(radarItems.publishedAt)],
  });

  if (items.length === 0) {
    console.log("Nenhuma detecção pendente da Prefeitura de Cotia.");
    process.exit(0);
  }

  let publicadas = 0;
  let fila = 0;

  for (const item of items) {
    const result = await importRadarItem(actor, item.id);
    if (!result.article) {
      console.log(`✗ ${result.error ?? result.status} — ${item.title.slice(0, 70)}`);
      fila += 1;
      continue;
    }

    await db
      .update(articles)
      .set({ cityId: COTIA_CITY_ID })
      .where(eq(articles.id, result.article.id));

    if (result.status === "aguardando_revisao") {
      const pub = await transitionArticle(actor, result.article.id, "publicar");
      if (pub.error) {
        console.log(`⚠ FILA (${pub.error}) — ${item.title.slice(0, 70)}`);
        fila += 1;
      } else {
        console.log(`✓ PUBLICADA — ${item.title.slice(0, 70)}`);
        publicadas += 1;

        // ── Destaque automático + Conexão Agora (PRT 019 · MÓDULO C) ──
        // SOMENTE notícia jornalística. Publicações administrativas,
        // oportunidades e revisões NUNCA recebem destaque nem live_update
        // (o helper re-lê a natureza no banco — segunda camada de defesa
        // além do gate do importAndAutoApprove).
        const highlight = await applyAutoHighlight({
          db,
          articleId: result.article.id,
          cityId: COTIA_CITY_ID,
          local: "Prefeitura de Cotia",
          title: item.title,
          description: item.excerpt?.slice(0, 240) ?? null,
          slug: result.article.slug,
          actorId: actor.actorId,
        });
        if (!highlight.highlighted) {
          console.log(`⛔ SEM DESTAQUE (${highlight.reason}) — ${item.title.slice(0, 70)}`);
        }
      }
    } else {
      console.log(`• ${result.status} — ${item.title.slice(0, 70)}`);
      fila += 1;
    }
  }

  console.log(`RESUMO: ${publicadas} publicadas · ${fila} na fila para revisão`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

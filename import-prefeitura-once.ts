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
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles, liveUpdates, radarItems, sources } from "@/lib/db/schema/editorial";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { importRadarItem } from "@/lib/radar/import";
import { transitionArticle } from "@/lib/services/article-service";

const COTIA_CITY_ID = "0da7f5dc-df70-4fd1-ad6a-60c5a94f3577";
const HOME_SLOTS = 3; // secundárias exibidas na home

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

        // ── Destaque automático (padrão none/home/featured/urgent) ──
        const featured = await db.query.articles.findFirst({
          where: eq(articles.destaque, "featured"),
        });
        if (!featured) {
          await db
            .update(articles)
            .set({ destaque: "featured" })
            .where(eq(articles.id, result.article.id));
        } else {
          const homeArticles = await db.query.articles.findMany({
            where: eq(articles.destaque, "home"),
            limit: HOME_SLOTS,
          });
          if (homeArticles.length < HOME_SLOTS) {
            await db
              .update(articles)
              .set({ destaque: "home" })
              .where(eq(articles.id, result.article.id));
          }
        }

        // ── Conexão Agora: registro em live_updates (com miniatura do artigo) ──
        const artigoLive = await db.query.articles.findFirst({
          where: eq(articles.id, result.article.id),
        });
        await db.insert(liveUpdates).values({
          title: item.title,
          description: item.excerpt?.slice(0, 240) ?? null,
          time: new Date(),
          cityId: COTIA_CITY_ID,
          local: "Prefeitura de Cotia",
          url: `/noticia/${result.article.slug}`,
          imageUrl: artigoLive?.imageCard ?? null,
          priority: "info",
          isActive: true,
          publishedBy: actor.actorId,
        });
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

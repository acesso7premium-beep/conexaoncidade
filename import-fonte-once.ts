/**
 * IMPORTADOR POR CIDADE — fontes oficiais (fonte RSS da Prefeitura).
 * Uso: npx tsx import-fonte-once.ts <slug-cidade> [--limite N] [--publicar]
 *
 *  - slug-cidade: slug da tabela cities (ex.: itapevi, osasco, ibiuna, cotia)
 *  - --limite N: processa no máximo N detecções mais recentes da fonte
 *  - --publicar: publica automaticamente o que passar na auditoria
 *    (sem a flag, os itens importados ficam como rascunho na fila de revisão)
 *
 * Seguro re-executar: itens importados são pulados; dedup por URL/título.
 * Padrão Conexão de Notícias: uma cidade por operação; a quantidade do lote
 * é definida na chamada (nunca presumida).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { getDb } from "@/lib/db";
import { articles, liveUpdates, radarItems, sources } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { importRadarItem } from "@/lib/radar/import";
import { transitionArticle } from "@/lib/services/article-service";

const HOME_SLOTS = 3;

function parseArgs(argv: string[]) {
  const citySlug = argv.find((a) => !a.startsWith("--"));
  const limitIdx = argv.indexOf("--limite");
  const limit = limitIdx >= 0 && argv[limitIdx + 1] ? parseInt(argv[limitIdx + 1], 10) : null;
  const publicar = argv.includes("--publicar");
  return { citySlug, limit: limit && limit > 0 ? limit : null, publicar };
}

async function main() {
  const { citySlug, limit, publicar } = parseArgs(process.argv.slice(2));
  if (!citySlug) {
    console.error("Uso: npx tsx import-fonte-once.ts <slug-cidade> [--limite N] [--publicar]");
    process.exit(1);
  }

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const city = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
  if (!city) {
    console.error(`Cidade não cadastrada: ${citySlug}`);
    process.exit(1);
  }
  const source = await db.query.sources.findFirst({ where: eq(sources.cityId, city.id) });
  if (!source) {
    console.error(`Fonte oficial não cadastrada para ${citySlug}.`);
    process.exit(1);
  }

  const actor = await getSystemActor();
  const items = await db.query.radarItems.findMany({
    where: and(
      eq(radarItems.sourceId, source.id),
      inArray(radarItems.status, ["novo", "analisando"])
    ),
    orderBy: [desc(radarItems.publishedAt)],
    ...(limit ? { limit } : {}),
  });

  if (items.length === 0) {
    console.log(`Nenhuma detecção pendente para ${city.name}.`);
    process.exit(0);
  }

  console.log(
    `Importando ${items.length} item(ns) de ${city.name} — modo: ${publicar ? "publicar" : "revisão (rascunho)"}`
  );

  let publicadas = 0;
  let rascunhos = 0;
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
      .set({ cityId: city.id })
      .where(eq(articles.id, result.article.id));

    if (!publicar) {
      console.log(`• RASCUNHO — ${item.title.slice(0, 70)}`);
      rascunhos += 1;
      continue;
    }

    if (result.status === "aguardando_revisao") {
      const pub = await transitionArticle(actor, result.article.id, "publicar");
      if (pub.error) {
        console.log(`⚠ FILA (${pub.error}) — ${item.title.slice(0, 70)}`);
        fila += 1;
      } else {
        console.log(`✓ PUBLICADA — ${item.title.slice(0, 70)}`);
        publicadas += 1;

        // Destaque automático (hero da home nunca fica vazio)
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

        // Conexão Agora (live_updates — com miniatura do artigo)
        const artigoLive = await db.query.articles.findFirst({
          where: eq(articles.id, result.article.id),
        });
        await db.insert(liveUpdates).values({
          title: item.title,
          description: item.excerpt?.slice(0, 240) ?? null,
          time: new Date(),
          cityId: city.id,
          local: `Prefeitura de ${city.name}`,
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

  console.log(
    `RESUMO ${city.name}: ${publicadas} publicadas · ${rascunhos} rascunhos · ${fila} na fila para revisão`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

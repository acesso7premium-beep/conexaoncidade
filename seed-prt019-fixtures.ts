/**
 * SEED — FIXTURES PRT 019 · MÓDULO C (HOMOLOGAÇÃO)
 * =====================================================================
 * Reproduz no banco de HOMOLOGAÇÃO o estado que causou o problema em
 * produção: os TRÊS editais 07/08/09-2026 (títulos verbatim capturados
 * do ar em 15/11/2026) publicados com destaque automático (featured/
 * home) e registros ativos no Conexão Agora — sem classificação de
 * natureza (nature NULL), como estavam na produção.
 *
 * O conteúdo dos editais é TEXTO DE FIXTURE (boilerplate administrativo
 * sintético apenas com os sinais que o classificador consome) — não
 * reproduz o texto oficial.
 *
 * Também cria 1 live_update de CONTROLE apontando para uma notícia
 * jornalística real do banco (classificada pelo mesmo classificador) —
 * o backfill NÃO pode desativá-la.
 *
 * Idempotente: pula fixtures já existentes (por slug).
 * Uso: DATABASE_URL=<lab> npx tsx seed-prt019-fixtures.ts
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, liveUpdates } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { classifyNature } from "@/lib/editorial/classify-nature";

const EDITAIS = [
  {
    title:
      "Edital de Chamamento Público nº 07/2026 – Serviço de Convivência e Fortalecimento de Vínculos – SCFV",
    slug: "edital-de-chamamento-publico-n-07-2026-servico-de-convivencia-e-fortalecimento-de-vinculos-scfv",
    destaque: "featured" as const,
    content:
      "<p>A Prefeitura de Cotia torna público o chamamento para seleção de entidades. Objeto: execução do Serviço de Convivência e Fortalecimento de Vínculos. Processo nº 1001/2026. O edital completo está disponível no anexo I.</p>",
  },
  {
    title: "Edital de Chamamento Público nº 08/2026 – SINPcD",
    slug: "edital-de-chamamento-publico-n-08-2026-sinpcd",
    destaque: "home" as const,
    content:
      "<p>Torna público o chamamento para seleção de entidades no âmbito do SINPcD. Dotação orçamentária própria. Anexo I disponível no portal. Recebimento das propostas conforme cronograma.</p>",
  },
  {
    title: "Edital de Chamento Público nº09/2026 – Serviço de Casa de Passagem para Adultos",
    slug: "edital-de-chamento-publico-n-09-2026-servico-de-casa-de-passagem-para-adultos",
    destaque: "home" as const,
    content:
      "<p>A Prefeitura faz saber que está aberto o chamamento para gestão do serviço de Casa de Passagem. Objeto: acolhimento de adultos em situação de rua. Data da sessão conforme edital. Anexos I e II disponíveis no portal.</p>",
  },
];

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const cotia = await db.query.cities.findFirst({
    where: eq(cities.slug, "cotia"),
  });

  const now = Date.now();
  let criados = 0;

  for (const [i, edital] of EDITAIS.entries()) {
    const existente = await db.query.articles.findFirst({
      where: eq(articles.slug, edital.slug),
    });
    if (existente) {
      console.log(`• JÁ EXISTE — ${edital.slug}`);
      continue;
    }
    const data = new Date(now - (i + 1) * 3600_000); // 1h/2h/3h atrás → topo do feed
    await db.insert(articles).values({
      title: edital.title,
      slug: edital.slug,
      content: edital.content,
      fonte: "Prefeitura de Cotia",
      originalUrl: `https://cotia.sp.gov.br/editais/${edital.slug}`,
      status: "publicada",
      destaque: edital.destaque,
      nature: null,
      natureReason: null,
      originalPublishedAt: data,
      publishedAt: data,
      createdAt: new Date(),
      updatedAt: new Date(),
      cityId: cotia?.id ?? null,
    });
    await db.insert(liveUpdates).values({
      title: edital.title,
      description: "Publicação da Prefeitura de Cotia (fixture PRT 019)",
      time: new Date(now - (i + 1) * 60_000),
      cityId: cotia?.id ?? null,
      local: "Prefeitura de Cotia",
      url: `/noticia/${edital.slug}`,
      priority: "info",
      isActive: true,
    });
    console.log(`✓ FIXTURE CRIADA — ${edital.slug} (destaque=${edital.destaque})`);
    criados += 1;
  }

  // CONTROLE: live_update de notícia jornalística real do banco
  const semNatureza = await db.query.articles.findMany({
    where: isNull(articles.nature),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
    limit: 200,
  });
  let controle: string | null = null;
  for (const a of semNatureza) {
    const r = classifyNature({
      title: a.title,
      content: a.content ?? null,
      sourceName: a.fonte ?? null,
      url: a.originalUrl ?? null,
    });
    if (r.nature === "noticia_jornalistica") {
      controle = a.slug;
      break;
    }
  }
  if (controle) {
    const jaExiste = await db.query.liveUpdates.findFirst({
      where: eq(liveUpdates.url, `/noticia/${controle}`),
    });
    if (!jaExiste) {
      await db.insert(liveUpdates).values({
        title: `CONTROLE PRT 019 — ${controle}`,
        description: "Fixture de controle (notícia jornalística — deve permanecer ativa)",
        time: new Date(now - 120_000),
        cityId: cotia?.id ?? null,
        local: "Prefeitura de Cotia",
        url: `/noticia/${controle}`,
        priority: "info",
        isActive: true,
      });
      console.log(`✓ LIVE DE CONTROLE CRIADA — /noticia/${controle}`);
    } else {
      console.log(`• LIVE DE CONTROLE JÁ EXISTE — /noticia/${controle}`);
    }
  } else {
    console.log("⚠ Nenhuma notícia jornalística candidata a controle encontrada.");
  }

  console.log(`SEED CONCLUÍDO: ${criados} fixtures novas`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

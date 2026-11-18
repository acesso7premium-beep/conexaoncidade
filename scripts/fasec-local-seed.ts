/**
 * SEED DE HOMOLOGAÇÃO LOCAL — PRT 024 FASE C (SOMENTE banco local de teste).
 * Cria dados REAIS no postgres docker local (portal_fasec) para validar a
 * bridge de visão geral com contagens verdadeiras (nunca em produção).
 *
 * Uso: npm run db:seed && npx tsx scripts/fasec-local-seed.ts
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });


import { getDb } from "../lib/db";
import {
  articles,
  editorialQueue,
  importJobs,
  importItems,
  sources,
  auditLogs,
} from "../lib/db/schema/editorial";
import { adCampaigns } from "../lib/db/schema/business";
import { distributionJobs } from "../lib/db/schema/distribution";
import { cities, categories } from "../lib/db/schema/taxonomy";
import { users } from "../lib/db/schema/community";

async function main() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL ausente — rode a partir da raiz do repo com .env.local");

  const city = (await db.select().from(cities).limit(1))[0];
  const cat = (await db.select().from(categories).limit(1))[0];
  if (!city || !cat) throw new Error("seed.ts (taxonomia) precisa rodar antes");

  const [user] = await db
    .insert(users)
    .values({ email: "editor.fasec@teste.local", name: "Editor FASE C", role: "editor", provider: "email" })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (!user) throw new Error("falha ao criar usuário de teste");

  // Notícias: 1 publicada (com views), 1 atualizada, 1 rascunho, 1 em_revisao
  const [pub] = await db
    .insert(articles)
    .values({
      title: "FASE C — notícia publicada de teste",
      slug: "fasec-noticia-publicada",
      status: "publicada",
      cityId: city.id,
      categoryId: cat.id,
      fonte: "Fonte Oficial de Teste",
      viewsCount: 42,
      publishedAt: new Date("2026-11-18T10:00:00-03:00"),
      createdBy: user.id,
    })
    .returning({ id: articles.id });
  await db.insert(articles).values([
    {
      title: "FASE C — notícia atualizada de teste",
      slug: "fasec-noticia-atualizada",
      status: "atualizada",
      cityId: city.id,
      categoryId: cat.id,
      fonte: "Fonte Oficial de Teste",
      viewsCount: 7,
      publishedAt: new Date("2026-11-17T18:30:00-03:00"),
      createdBy: user.id,
    },
    {
      title: "FASE C — rascunho de teste",
      slug: "fasec-rascunho",
      status: "rascunho",
      cityId: city.id,
      categoryId: cat.id,
      createdBy: user.id,
    },
    {
      title: "FASE C — em revisão de teste",
      slug: "fasec-em-revisao",
      status: "em_revisao",
      cityId: city.id,
      categoryId: cat.id,
      createdBy: user.id,
    },
  ]);

  // Fila editorial: 2 aguardando_revisao + 1 erro
  await db.insert(editorialQueue).values([
    { entryType: "manual", status: "aguardando_revisao", title: "Fila — item A", createdAt: new Date() },
    { entryType: "url", status: "aguardando_revisao", title: "Fila — item B", createdAt: new Date() },
    { entryType: "json", status: "erro", title: "Fila — item com erro", errors: [{ field: "titulo", message: "ausente" }], createdAt: new Date() },
  ]);

  // Importações: 1 job com 1 falha + 1 item em erro
  const [job] = await db
    .insert(importJobs)
    .values({ kind: "lote", status: "concluido", total: 3, processed: 2, failed: 1 })
    .returning({ id: importJobs.id });
  await db.insert(importItems).values({ jobId: job.id, position: 1, input: "https://exemplo-teste.local/1", status: "erro", error: "HTTP 404" });

  // Fontes: 2 ativas, 1 com último erro
  await db.insert(sources).values([
    { name: "Fonte Teste A", url: "https://exemplo-teste.local/rss", isActive: true },
    { name: "Fonte Teste B", url: "https://exemplo-teste.local/feed", isActive: true, lastError: "timeout" },
  ]);

  // Campanhas: 1 ativa + 1 sem criativo
  await db.insert(adCampaigns).values([
    { name: "Campanha Ativa FASE C", status: "ativa", isActive: true },
    { name: "Campanha Sem Criativo FASE C", status: "sem_criativo", isActive: true },
  ]);

  // Distribuição: 1 pendente + 1 erro
  await db.insert(distributionJobs).values([
    { articleId: pub.id, channel: "conexao_id", status: "pendente" },
    { articleId: pub.id, channel: "telegram", status: "erro", error: "canal indisponível" },
  ]);

  // Auditoria: 2 registros
  await db.insert(auditLogs).values([
    { actorId: user.id, action: "artigo.publicar", entityType: "article", entityId: pub.id },
    { actorId: user.id, action: "importacao.criar", entityType: "import_job", entityId: job.id },
  ]);

  console.log("SEED FASE C OK — dados de teste criados no banco local portal_fasec");
  process.exit(0);
}

main().catch((e) => {
  console.error("SEED FALHOU:", e);
  process.exit(1);
});

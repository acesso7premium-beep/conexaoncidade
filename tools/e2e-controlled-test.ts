/**
 * E2E CONTROLADO (PROMPT FINAL §12): cria artigo de teste → publica →
 * traduz EN/ES → gera Web Story → tenta Conexão ID → imprime evidências.
 * O artigo é ARQUIVADO no final do fluxo (não fica público).
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { webstories } from "@/lib/db/schema/media";
import { createArticle, transitionArticle } from "@/lib/services/article-service";
import { getSystemActor } from "@/lib/editorial/autoapprove";
import { enqueueDistributionJob, runPendingJobs } from "@/lib/jobs";
import { distributionJobs } from "@/lib/db/schema/distribution";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");
  const actor = await getSystemActor();
  const stamp = Date.now();
  const slug = `teste-operacional-distribuicao-${stamp}`;

  // 1. Cria o artigo de teste (rascunho)
  const created = await createArticle(actor, {
    title: "Teste operacional de distribuição — não divulgar",
    slug,
    chapeu: "Teste interno",
    subtitle:
      "Artigo controlado para validação ponta a ponta de publicação, tradução e distribuição.",
    content:
      "<p>Este artigo foi criado automaticamente para validar o fluxo completo de publicação, tradução e distribuição do Portal Conexão na Cidade.</p><p>Dados de teste: 123 participantes, data 21 de setembro de 2026, bairro Centro de Cotia.</p><blockquote><p>Preservação obrigatória de fatos, números, datas, nomes e siglas nas traduções.</p></blockquote>",
    summaryPoints: [
      "Validação E2E controlada do sistema de distribuição",
      "Traduções EN e ES geradas por serviço real",
      "Web Story derivada apenas dos dados reais da matéria",
    ],
    fonte: "Equipe técnica",
    generateWebStory: true,
  });
  if (created.errors?.length) {
    console.error("ERRO_CRIACAO", JSON.stringify(created.errors));
    process.exit(1);
  }
  const articleId = created.article!.id;
  console.log(`✓ Artigo criado: ${articleId} (${slug})`);

  // 2. Publica (dispara o hook de enfileiramento por tabela)
  const published = await transitionArticle(actor, articleId, "publicar");
  if (published.error) {
    console.error("ERRO_PUBLICACAO", published.error);
    process.exit(1);
  }
  console.log(`✓ Publicado (status: ${published.article?.status})`);

  // 3. Garante os 4 canais enfileirados (idempotente)
  for (const channel of ["webstory", "translate_en", "translate_es", "conexao_id"]) {
    const r = await enqueueDistributionJob(articleId, channel, actor.actorId);
    console.log(`${r.created ? "✓ enfileirado" : "• já existia"} ${channel}`);
  }

  // 4. Processa a fila imediatamente (mesmo caminho do cron)
  const processed = await runPendingJobs(20);
  console.log(`\nRunner: ${processed.processed} job(s) processado(s).`);

  // 5. Coleta evidências do banco
  const trs = await db
    .select()
    .from(articleTranslations)
    .where(eq(articleTranslations.articleId, articleId));
  const storyRows = await db
    .select()
    .from(webstories)
    .where(eq(webstories.articleId, articleId));
  const story = storyRows[0] ?? null;
  const jobs = await db
    .select()
    .from(distributionJobs)
    .where(eq(distributionJobs.articleId, articleId));

  console.log("\n=== EVIDÊNCIAS ===");
  console.log(JSON.stringify({
    article: { id: articleId, slug, url: `/noticia/${slug}` },
    translations: trs.map((t) => ({
      language: t.language,
      slug: t.slug,
      status: t.status,
      title: t.title?.slice(0, 60),
    })),
    webstory: story
      ? { slug: story.slug, status: story.status, url: `/webstories/${story.slug}` }
      : null,
    jobs: jobs.map((j) => ({
      channel: j.channel,
      status: j.status,
      attempts: j.attempts,
      error: j.error?.slice(0, 120) ?? null,
    })),
  }, null, 2));

  // 6. Arquiva o artigo de teste (não fica público)
  const archived = await transitionArticle(actor, articleId, "arquivar");
  console.log(archived.error ? `✗ arquivar falhou: ${archived.error}` : "✓ Artigo arquivado (fim do teste)");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

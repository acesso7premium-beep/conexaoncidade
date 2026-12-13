/**
 * VERIFICAÇÃO END-TO-END DO GATE DE NATUREZA EDITORIAL (MÓDULO B)
 * =====================================================================
 * Valida no banco LOCAL a cadeia completa:
 *   classificação → importAndAutoApprove (gate) → persistência da natureza
 *   → filtro do feed público (queryArticles).
 *
 * Casos:
 *   1. Edital (título forte, fonte AUTOAPROVADA) → NUNCA publicada;
 *      rascunho com nature=publicacao_administrativa + motivo.
 *   2. Notícia legítima (fonte AUTOAPROVADA) → publicada;
 *      nature=noticia_jornalistica.
 *   3. queryArticles esconde a publicação administrativa por padrão e a
 *      mostra apenas com includeAdminPublications=true.
 *
 * Os registros de teste são APAGADOS ao final (só o que o teste criou).
 * Uso: DATABASE_URL=... npx tsx verify-nature-gate.ts
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, sources } from "@/lib/db/schema/editorial";
import { classifyNature } from "@/lib/editorial/classify-nature";
import { importAndAutoApprove, getSystemActor } from "@/lib/editorial/autoapprove";
import { queryArticles } from "@/lib/data/articles";

const PREFIX = `VERIF-MODULO-B-${Date.now()}`;

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const actor = await getSystemActor();

  // Fonte de teste AUTOAPROVADA — se a natureza não bloquear, publicaria.
  const [source] = await db
    .insert(sources)
    .values({
      name: `${PREFIX} fonte-teste`,
      url: "https://example.com/verif-modulo-b",
      type: "html",
      publicationMode: "autoaprovada",
      isActive: true,
    })
    .returning();
  const sourceId = source.id;

  const createdIds: string[] = [];
  let falhas = 0;
  const check = (label: string, ok: boolean, detail?: string) => {
    console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
    if (!ok) falhas += 1;
  };

  try {
    // ── CASO 1: EDITAL ────────────────────────────────────────────────
    const editalInput = {
      title: "Edital de Chamamento Público nº 09/2026 — Serviço de Acolhimento",
      slug: `${PREFIX.toLowerCase()}-edital`,
      content:
        "<p>A Prefeitura torna público o chamamento para seleção de entidades.</p><p>Objeto: parceria para gestão do serviço. Processo nº 1234/2026. O edital completo está no anexo I.</p>",
      fonte: "Prefeitura de Cotia",
      originalUrl: "https://www.cotia.sp.gov.br/editais/chamamento-09-2026",
      cityId: null,
      tagNames: [],
    };
    const nat1 = classifyNature({
      title: editalInput.title,
      content: editalInput.content,
      sourceName: editalInput.fonte,
      url: editalInput.originalUrl,
    });
    const r1 = await importAndAutoApprove({
      sourceId,
      normalizedInput: editalInput,
      title: editalInput.title,
      url: editalInput.originalUrl,
      audit: {
        perfect: true,
        approved: true,
        errors: [],
        warnings: [],
        score: 100,
      } as never,
      actor,
      natureGate: { nature: nat1.nature, reason: nat1.reason, confidence: nat1.confidence },
    });
    check("CASO 1 — classificador aponta publicacao_administrativa", nat1.nature === "publicacao_administrativa", nat1.nature);
    check("CASO 1 — gate bloqueia mesmo com fonte autoaprovada", r1.ok && r1.status === "bloqueada", r1.status);
    const editalRow = r1.articleId ? await db.query.articles.findFirst({ where: eq(articles.id, r1.articleId) }) : null;
    check("CASO 1 — rascunho preservado (nada apagado)", Boolean(editalRow), editalRow?.status);
    check("CASO 1 — natureza + motivo persistidos", editalRow?.nature === "publicacao_administrativa" && Boolean(editalRow?.natureReason));
    if (editalRow?.id) createdIds.push(editalRow.id);

    // ── CASO 2: NOTÍCIA LEGÍTIMA ─────────────────────────────────────
    const noticiaInput = {
      title: "Prefeitura anuncia ampliação do atendimento nas UBSs da cidade",
      slug: `${PREFIX.toLowerCase()}-noticia`,
      content:
        "<p>A prefeitura anunciou nesta terça-feira a ampliação do horário de atendimento das UBSs.</p><p>Segundo o secretário de Saúde, a medida começa em dezembro.</p>",
      fonte: "Prefeitura de Cotia",
      originalUrl: "https://www.cotia.sp.gov.br/noticias/ubs-ampliacao",
      cityId: null,
      tagNames: [],
    };
    const nat2 = classifyNature({
      title: noticiaInput.title,
      content: noticiaInput.content,
      sourceName: noticiaInput.fonte,
      url: noticiaInput.originalUrl,
    });
    const r2 = await importAndAutoApprove({
      sourceId,
      normalizedInput: noticiaInput,
      title: noticiaInput.title,
      url: noticiaInput.originalUrl,
      audit: {
        perfect: true,
        approved: true,
        errors: [],
        warnings: [],
        score: 100,
      } as never,
      actor,
      natureGate: { nature: nat2.nature, reason: nat2.reason, confidence: nat2.confidence },
    });
    check("CASO 2 — classificador aponta noticia_jornalistica", nat2.nature === "noticia_jornalistica", nat2.nature);
    check("CASO 2 — fonte autoaprovada publica", r2.ok && r2.status === "publicada", r2.status);
    if (r2.articleId) createdIds.push(r2.articleId);

    // ── CASO 3: FILTRO DO FEED ────────────────────────────────────────
    // Cenário real: a redação decide PUBLICAR a publicação administrativa
    // deliberadamente — mesmo assim ela fica fora do feed por padrão.
    if (editalRow?.id) {
      const { transitionArticle } = await import("@/lib/services/article-service");
      const pub = await transitionArticle(actor, editalRow.id, "publicar");
      check("CASO 3 — preparação: edital publicável pela redação", !pub.error, pub.error ?? "publicada");
      const feedDefault = await queryArticles({ page: 1, limit: 50 });
      const feedComAdmin = await queryArticles({ page: 1, limit: 50, includeAdminPublications: true });
      const estaEscondida = !feedDefault.items.some((a) => a.id === editalRow.id);
      const apareceComOpt = feedComAdmin.items.some((a) => a.id === editalRow.id);
      check("CASO 3 — publicação administrativa fora do feed por padrão", estaEscondida);
      check("CASO 3 — visível com includeAdminPublications=true", apareceComOpt);
    } else {
      check("CASO 3 — (pulado: caso 1 não criou artigo)", false);
    }
  } finally {
    // LIMPEZA — apaga apenas o que este teste criou.
    for (const id of createdIds) {
      await db.delete(articles).where(eq(articles.id, id));
    }
    await db.delete(sources).where(eq(sources.id, sourceId));
    console.log(`LIMPEZA: ${createdIds.length} artigos e 1 fonte de teste removidos.`);
  }

  console.log(falhas === 0 ? "\nRESULTADO: 100% PASS" : `\nRESULTADO: ${falhas} FALHA(S)`);
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * IMPORTADOR CONTROLADO — Agência Brasil (PRT 019 · MÓDULO D)
 * =====================================================================
 * RSS oficial: https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml
 *
 * LICENCIAMENTO (confirmado no próprio feed — 16/11/2026): o canal
 * declara que "distribui gratuitamente informações de interesse público.
 * As notícias podem ser reproduzidas desde que citada a fonte." A
 * atribuição é aplicada em TODA importação: fonte "Agência Brasil" +
 * rodapé de crédito com o repórter (dc:creator) preservado no conteúdo.
 *
 * CONTROLE (a redação decide — nunca aprovação cega):
 *   · NUNCA publica sozinho: publicationMode=manual → todo item vira
 *     RASCUNHO na fila editorial para revisão humana;
 *   · NENHUM destaque automático, NENHUM registro no Conexão Agora;
 *   · Gate de natureza (MÓDULO B): somente noticia_jornalistica vira
 *     rascunho; demais naturezas são descartadas com motivo no log;
 *   · Dedup por URL/título (mesmo fluxo dos demais importadores);
 *   · Conteúdo sanitizado com sanitizeEditorialHtml (allowlist do
 *     portal: p/h2/blockquote/strong/ul/li — pixels de rastreamento e
 *     scripts da EBC são descartados, o texto é preservado).
 *
 * Seguro re-executar: dedup por URL/título; rascunhos duplicados não
 * são criados.
 * Uso: npx tsx import-agenciabrasil-once.ts [--limite N]  (padrão 10)
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { eq } from "drizzle-orm";
import { XMLParser } from "fast-xml-parser";
import { getDb } from "@/lib/db";
import { sources } from "@/lib/db/schema/editorial";
import { categories } from "@/lib/db/schema/taxonomy";
import { getSystemActor, importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { auditEditorial } from "@/lib/editorial/audit";
import { classifyArticle } from "@/lib/editorial/classify";
import { classifyNature } from "@/lib/editorial/classify-nature";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import { sanitizeEditorialHtml } from "@/lib/editorial/sanitize";
import { slugify } from "@/lib/services/article-service";
import type { ArticleInput } from "@/lib/services/article-service";

const RSS_URL = "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml";
const FONTE_NOME = "Agência Brasil";
const CREDITO_LICENCA =
  "Conteúdo reproduzido com atribuição à Agência Brasil (EBC), conforme a licença de uso declarada pela agência: “As notícias podem ser reproduzidas desde que citada a fonte.”";

interface FeedItem {
  title: string;
  link: string;
  description?: string;
  pubDate?: string;
  "imagem-destaque"?: string;
  "dc:creator"?: string;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  const limitIdx = process.argv.indexOf("--limite");
  const limit = limitIdx >= 0 && process.argv[limitIdx + 1] ? parseInt(process.argv[limitIdx + 1], 10) : 10;
  if (!Number.isFinite(limit) || limit <= 0 || limit > 100) {
    console.error("--limite deve ser um número entre 1 e 100.");
    process.exit(1);
  }

  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  // ── Fonte controlada (manual) — criada se ainda não existir ──
  let source = await db.query.sources.findFirst({ where: eq(sources.url, RSS_URL) });
  if (!source) {
    // Sem índice único em sources.url — a checagem acima evita duplicar
    // em execuções sequenciais (CLI manual; corrida não é um cenário).
    [source] = await db
      .insert(sources)
      .values({
        name: FONTE_NOME,
        url: RSS_URL,
        type: "rss",
        publicationMode: "manual",
        isActive: true,
        mainUrl: "https://agenciabrasil.ebc.com.br",
        newsUrl: "https://agenciabrasil.ebc.com.br/ultimas-noticias",
      })
      .returning();
    console.log(`Fonte cadastrada: ${FONTE_NOME} (publicationMode=manual)`);
  }
  if (!source) throw new Error("Não foi possível localizar/criar a fonte.");

  // ── RSS oficial ──
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let xml: string;
  try {
    const res = await fetch(RSS_URL, { signal: controller.signal, headers: { "User-Agent": "Portal Conexao na Cidade (importador controlado PRT 019)" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const parsed = new XMLParser({ ignoreAttributes: false }).parse(xml);
  const rawItems: unknown[] = Array.isArray(parsed?.rss?.channel?.item)
    ? parsed.rss.channel.item
    : parsed?.rss?.channel?.item
      ? [parsed.rss.channel.item]
      : [];
  const items = (rawItems as FeedItem[]).slice(0, limit);
  if (items.length === 0) {
    console.log("Nenhum item no feed.");
    process.exit(0);
  }

  const actor = await getSystemActor();
  let rascunhos = 0;
  let duplicadas = 0;
  let naturezaBloqueadas = 0;
  let falhas = 0;

  for (const item of items) {
    try {
      const title = item.title?.trim();
      const url = item.link?.trim();
      if (!title || !url) {
        falhas += 1;
        console.log(`✗ ITEM SEM TÍTULO/URL — pulado`);
        continue;
      }

      const duplicate = await findDuplicateArticle({ url, title });
      if (duplicate) {
        console.log(`• DUPLICADA — ${title.slice(0, 60)}`);
        duplicadas += 1;
        continue;
      }

      const descHtml = item.description ?? "";
      const content = sanitizeEditorialHtml(descHtml).trim();

      // Gate de natureza (MÓDULO B) — só notícia jornalística vira rascunho
      const nature = classifyNature({
        title,
        content,
        sourceName: FONTE_NOME,
        sourceType: "rss",
        url,
      });
      if (nature.nature !== "noticia_jornalistica") {
        console.log(`⛔ ${nature.nature.toUpperCase()} — ${title.slice(0, 60)}`);
        naturezaBloqueadas += 1;
        continue;
      }

      const classification = classifyArticle({ title, content });
      const category = classification.categorySlug
        ? await db.query.categories.findFirst({
            where: eq(categories.slug, classification.categorySlug),
          })
        : null;

      // Atribuição obrigatória: fonte + rodapé de crédito no conteúdo
      const reporter = item["dc:creator"]?.trim();
      const creditFooter = [
        `<p><em>Fonte: ${FONTE_NOME}${reporter ? ` — ${reporter}` : ""}.</em></p>`,
        `<p><em>${CREDITO_LICENCA}</em></p>`,
      ].join("");
      const contentComCredito = `${content}${creditFooter}`;

      const excerpt = stripHtmlToText(descHtml);
      const heroUrl = item["imagem-destaque"]?.trim() || null;
      const pubIso = item.pubDate ? new Date(item.pubDate).toISOString() : null;

      const normalizedInput: ArticleInput = {
        title,
        slug: slugify(title).slice(0, 100).replace(/-+$/, "") || `abr-${Date.now()}`,
        content: contentComCredito,
        subtitle: excerpt.slice(0, 160) || null,
        fonte: FONTE_NOME,
        originalUrl: url,
        originalPublishedAt: pubIso,
        imageCard: heroUrl,
        imageHero: heroUrl,
        imageOg: heroUrl,
        imageAlt: heroUrl ? `Imagem: ${title}` : null,
        imageCredit: heroUrl ? (reporter ?? FONTE_NOME) : null,
        categoryId: category?.id ?? null,
        tagNames: classification.tagNames,
        summaryPoints: null,
      };

      const audit = auditEditorial({
        hasSource: true,
        originalPublishedAt: pubIso,
        title,
        content: contentComCredito,
        imageBelongsToArticle: Boolean(heroUrl),
        hasImage: Boolean(heroUrl),
        categoryValid: Boolean(category),
        tags: classification.tagNames,
        seoMetaDescription: excerpt.slice(0, 200) || null,
        seoMetaTitle: null,
        htmlHasScript: false,
        duplicate: false,
        excerpt,
      });

      // MODO MANUAL: cria RASCUNHO para revisão humana — nunca publica.
      const result = await importAndAutoApprove({
        sourceId: source.id,
        normalizedInput,
        title,
        url,
        audit,
        actor,
        natureGate: { nature: nature.nature, reason: nature.reason, confidence: nature.confidence },
      });

      if (!result.ok || !result.articleId) {
        console.log(`✗ ${result.reason ?? "falha"} — ${title.slice(0, 60)}`);
        falhas += 1;
        continue;
      }
      console.log(`• RASCUNHO (${result.status}) — ${title.slice(0, 60)}`);
      rascunhos += 1;
    } catch (error) {
      falhas += 1;
      console.log(`✗ ERRO — ${item.link?.slice(0, 60) ?? "?"} — ${error instanceof Error ? error.message.slice(0, 80) : "erro"}`);
    }
  }

  console.log(`RESUMO: ${rascunhos} rascunhos · ${duplicadas} duplicadas · ${naturezaBloqueadas} bloqueadas pela natureza · ${falhas} falhas`);
  console.log("NENHUMA publicação automática, destaque ou live_update foi gerado.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

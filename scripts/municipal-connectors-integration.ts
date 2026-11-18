/**
 * INTEGRAÇÃO G2 — conectores municipais (PRT 024 FASE G)
 * =====================================================================
 * Harness repetível: registra as fontes homologadas na auditoria G1 no
 * banco LOCAL de lab, prova a verificação incremental (2ª execução = 0
 * novas detecções) e exercita o modo "referencia" (§11) na importação.
 *
 * USO (banco local de lab somente — NUNCA em produção):
 *   npx tsx scripts/municipal-connectors-integration.ts
 *
 * Rede: somente leitura HTTP em sites públicos oficiais homologados.
 * Dados: descartáveis (banco de lab). Produção: intocada.
 */

import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, radarItems, sources } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import { users } from "@/lib/db/schema/community";
import {
  MUNICIPAL_CONNECTORS,
  ensureMunicipalSources,
  buildReferenceContent,
} from "@/lib/municipal/connector";
import { checkSource } from "@/lib/radar/check";
import { importRadarItem } from "@/lib/radar/import";
import { fetchPageSafe } from "@/lib/noticias-ai/pipeline";
import { extractFromHtml } from "@/lib/noticias-ai/extract";

let pass = 0;
let fail = 0;
function check(cond: boolean, label: string, detail = "") {
  if (cond) {
    pass += 1;
    console.log(`  ✔ ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    fail += 1;
    console.log(`  ✘ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível (DATABASE_URL não resolvido).");
  console.log("Banco local de lab conectado.\n");

  // ── 1) Registro idempotente das fontes homologadas ──
  console.log("1) ensureMunicipalSources (idempotente)");
  const first = await ensureMunicipalSources();
  console.log(`   1ª execução: created=${first.created} existing=${first.existing}`);
  check(first.created === MUNICIPAL_CONNECTORS.length || first.existing > 0,
    "fontes registradas (ou já existentes)");
  const second = await ensureMunicipalSources();
  check(second.created === 0 && second.existing === MUNICIPAL_CONNECTORS.length,
    "2ª execução idempotente (0 criadas, todas existentes)",
    `created=${second.created} existing=${second.existing}`);

  console.log("2) política das fontes municipais (manual + referencia)");
  let policyOk = true;
  let cityOk = true;
  for (const spec of MUNICIPAL_CONNECTORS) {
    const source = await db.query.sources.findFirst({ where: eq(sources.url, spec.urls[0]) });
    if (!source) {
      policyOk = false;
      console.log(`   ✘ fonte ausente: ${spec.urls[0]}`);
      continue;
    }
    const cfg = (source.config ?? {}) as { reuse?: string };
    if (source.publicationMode !== "manual" || cfg.reuse !== "referencia") policyOk = false;
    if (!source.cityId) cityOk = false;
  }
  check(policyOk, "todas com publicationMode manual e reuse referencia");
  check(cityOk, "todas com município identificado (cityId)");

  // ── 3) Verificação INCREMENTAL em fonte real homologada (rss + html) ──
  console.log("3) verificação incremental (fonte real homologada)");
  const rssSpec = MUNICIPAL_CONNECTORS.find((s) => s.citySlug === "osasco")!;
  const rssSource = await db.query.sources.findFirst({ where: eq(sources.url, rssSpec.urls[0]) });
  if (!rssSource) throw new Error("fonte rss não encontrada");
  const r1 = await checkSource(rssSource.id);
  console.log(`   rss Osasco 1ª: fetched=${r1.fetched} new=${r1.newItems}${r1.error ? ` erro=${r1.error}` : ""}`);
  check(!r1.error && r1.fetched > 0, "1ª verificação rss trouxe itens reais", `fetched=${r1.fetched}`);
  const r2 = await checkSource(rssSource.id);
  check(r2.newItems === 0, "2ª verificação rss é incremental (0 novas)",
    `fetched=${r2.fetched} new=${r2.newItems}`);

  const htmlSpec = MUNICIPAL_CONNECTORS.find((s) => s.citySlug === "vargem-grande-paulista")!;
  const htmlSource = await db.query.sources.findFirst({ where: eq(sources.url, htmlSpec.urls[0]) });
  if (!htmlSource) throw new Error("fonte html não encontrada");
  const h1 = await checkSource(htmlSource.id);
  console.log(`   html VGP 1ª: fetched=${h1.fetched} new=${h1.newItems}${h1.error ? ` erro=${h1.error}` : ""}`);
  check(!h1.error && h1.fetched > 0, "1ª verificação html (listagem estática) trouxe itens reais",
    `fetched=${h1.fetched}`);
  const h2 = await checkSource(htmlSource.id);
  check(h2.newItems === 0, "2ª verificação html é incremental (0 novas)",
    `fetched=${h2.fetched} new=${h2.newItems}`);

  // ── 4) Modo "referencia" na importação (§11) ──
  console.log("4) importação em modo referencia (fila editorial)");
  const actor = await db.query.users.findFirst({ where: eq(users.email, "admin.fasec@teste.com") });
  if (!actor) throw new Error("ator de teste não encontrado");
  const item = await db.query.radarItems.findFirst({
    where: (t, { and }) => and(eq(t.sourceId, rssSource.id), eq(t.status, "novo")),
    orderBy: (t, { desc }) => [desc(t.detectedAt)],
  });
  if (!item) throw new Error("nenhuma detecção nova para importar");
  const imported = await importRadarItem(
    { actorId: actor.id, actorRole: actor.role },
    item.id
  );
  check(Boolean(imported.article), "importação referencia criou matéria", imported.error ?? imported.status ?? "");
  if (imported.article) {
    const article = await db.query.articles.findFirst({ where: eq(articles.id, imported.article.id) });
    if (!article) throw new Error("matéria não encontrada após importação");
    check(article.originalUrl === item.url, "URL original preservada", item.url.slice(0, 80));
    check(article.status !== "publicada", "NÃO publicada automaticamente (fila editorial)",
      `status=${article.status}`);
    const content = article.content ?? "";
    check(content.includes("link original"), "conteúdo referencia indica o link original");
    // Prova de não-republicação + igualdade com o resumo REAL da página fonte.
    try {
      const page = await fetchPageSafe(item.url);
      const ex = extractFromHtml(page, item.url);
      const fullText = (ex.contentHtml ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      const probe = fullText.slice(0, 120);
      check(probe.length > 0 ? !content.includes(probe) : true,
        "corpo integral da fonte NÃO foi republicado",
        probe.length > 0 ? "sonda de 120 chars ausente do conteúdo" : "página sem corpo extraível (sem sonda)");
      const expected = buildReferenceContent({
        excerpt: ex.excerpt ?? item.excerpt,
        sourceName: rssSource.name,
      });
      check(content === expected, "conteúdo = resumo permitido + indicação de fonte",
        `${content.length} chars`);
    } catch (error) {
      console.log(`   (verificação de conteúdo pulada: ${error instanceof Error ? error.message : error})`);
    }
  }

  // ── 5) Cidades municipais criadas quando ausentes ──
  for (const slug of ["embu-guacu", "sao-lourenco-da-serra"]) {
    const city = await db.query.cities.findFirst({ where: eq(cities.slug, slug) });
    check(Boolean(city), `cidade ${slug} na taxonomia`, city?.name ?? "ausente");
  }

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("FALHA DO HARNESS:", error instanceof Error ? error.message : error);
  process.exit(1);
});

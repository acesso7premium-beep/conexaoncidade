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

  // ── 6) G3 — cobertura municipal: 14 cidades ativas no banco de lab ──
  console.log("6) G3 — cobertura das 14 cidades (§12 da missão)");
  const { cities: configCities } = await import("@/lib/config");
  check(configCities.length === 14, "config lista as 14 cidades", `n=${configCities.length}`);
  for (const c of configCities) {
    await db
      .insert(cities)
      .values({ slug: c.slug, name: c.name, state: c.state ?? "SP", isActive: true })
      .onConflictDoNothing({ target: [cities.slug] });
  }
  const activeRows = await db.query.cities.findMany();
  const missing = configCities.filter((c) => !activeRows.some((r) => r.slug === c.slug));
  check(missing.length === 0, "14 cidades ativas no banco de lab", missing.map((m) => m.slug).join(",") || "nenhuma ausente");

  // ── 7) G3 — páginas municipais no dev server local (3261) ──
  console.log("7) G3 — rotas /[cidade] reais no dev server");
  const BASE = process.env.MUNICIPAL_DEV_BASE ?? "http://127.0.0.1:3261";
  async function fetchWithRetry(url: string, attempts = 3): Promise<{ status: number; body: string }> {
    let last: Error | null = null;
    for (let i = 0; i < attempts; i += 1) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
        return { status: res.status, body: await res.text() };
      } catch (error) {
        last = error instanceof Error ? error : new Error(String(error));
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
    throw last ?? new Error("fetch falhou");
  }
  try {
    let routesOk = 0;
    const failures: string[] = [];
    for (const c of configCities) {
      const { status, body } = await fetchWithRetry(`${BASE}/${c.slug}`);
      const titleOk = body.includes(`>Notícias de ${c.name} | Conexão na Cidade<`);
      if (status === 200 && titleOk) routesOk += 1;
      else failures.push(`${c.slug} (${status}, título=${titleOk ? "ok" : "ausente"})`);
    }
    check(routesOk === 14, "14 páginas municipais renderizam com título real", `${routesOk}/14`);
    if (failures.length) console.log(`   falhas: ${failures.join("; ")}`);

    const cidadesPage = await fetchWithRetry(`${BASE}/cidades`);
    check(cidadesPage.status === 200 && cidadesPage.body.includes("Todas as cidades"),
      "/cidades renderiza a grade de cobertura");
    for (const c of configCities) {
      if (!cidadesPage.body.includes(`href="/${c.slug}"`)) {
        check(false, `/cidades referencia ${c.slug}`, "link ausente na grade");
      }
    }

    const sitemapXml = await fetchWithRetry(`${BASE}/sitemap.xml`);
    const { siteConfig } = await import("@/lib/config");
    const inSitemap = configCities.filter((c) =>
      sitemapXml.body.includes(`<loc>${siteConfig.url}/${c.slug}</loc>`)
    );
    check(inSitemap.length === 14, "sitemap.xml contém as 14 URLs municipais", `${inSitemap.length}/14 (base ${siteConfig.url})`);

    // Cidade sem notícias: estado vazio HONESTO (sem dados inventados)
    const emptyCity = await fetchWithRetry(`${BASE}/sao-paulo`);
    check(
      emptyCity.status === 200 && emptyCity.body.includes("Nenhuma notícia publicada em São Paulo ainda"),
      "cidade sem notícias exibe estado vazio honesto (nada inventado)"
    );
  } catch (error) {
    check(false, "verificação HTTP do dev server", error instanceof Error ? error.message : String(error));
    console.log("   (dev server local em 3261 indisponível — verificação HTTP não executada)");
  }

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("FALHA DO HARNESS:", error instanceof Error ? error.message : error);
  process.exit(1);
});

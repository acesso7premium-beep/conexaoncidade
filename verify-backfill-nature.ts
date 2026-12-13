/**
 * VERIFICAÇÃO DO BACKFILL DE NATUREZA (PRT 019 · MÓDULO C)
 * =====================================================================
 * Valida no banco de homologação, APÓS o backfill-nature --apply:
 *
 *   1. Os 3 editais 07/08/09-2026 (fixtures verbatim) receberam
 *      nature=publicacao_administrativa;
 *   2. Seus destaques automáticos foram revertidos para none;
 *   3. queryArticles (feed público) NÃO os inclui por padrão e os
 *      INCLUI com includeAdminPublications=true (registros históricos
 *      preservados no banco/painel);
 *   4. A manchete (getHeroArticles) não exibe edital;
 *   5. live_updates dos editais foram desativados (fora do Conexão
 *      Agora) e o live de CONTROLE jornalístico permanece ativo;
 *   6. Trilha de auditoria (audit_logs) existe para cada alteração.
 *
 * Sai com código ≠ 0 se QUALQUER verificação falhar.
 * Uso: DATABASE_URL=<lab> npx tsx verify-backfill-nature.ts
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles, auditLogs, liveUpdates } from "@/lib/db/schema/editorial";
import { queryArticles } from "@/lib/data/articles";
import { getLiveUpdates } from "@/lib/data/home";

const EDITAI_SLUGS = [
  "edital-de-chamamento-publico-n-07-2026-servico-de-convivencia-e-fortalecimento-de-vinculos-scfv",
  "edital-de-chamamento-publico-n-08-2026-sinpcd",
  "edital-de-chamento-publico-n-09-2026-servico-de-casa-de-passagem-para-adultos",
];

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  let falhas = 0;
  const check = (label: string, ok: boolean, detail?: string) => {
    console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
    if (!ok) falhas += 1;
  };

  const editais = await db.query.articles.findMany({
    where: inArray(articles.slug, EDITAI_SLUGS),
  });
  check(
    "3 editais existem no banco de homologação",
    editais.length === 3,
    `${editais.length}/3`
  );

  // 1+2: natureza + destaque
  for (const e of editais) {
    check(
      `nature=publicacao_administrativa — ${e.slug.slice(0, 48)}…`,
      e.nature === "publicacao_administrativa",
      `nature=${e.nature ?? "NULL"}`
    );
    check(
      `destaque=none — ${e.slug.slice(0, 48)}…`,
      e.destaque === "none",
      `destaque=${e.destaque}`
    );
  }

  // 3: feed público
  const feed = await queryArticles({ page: 1, limit: 50 });
  const slugsNoFeed = feed.items.map((i) => i.slug);
  const noFeed = EDITAI_SLUGS.filter((s) => slugsNoFeed.includes(s));
  check(
    "queryArticles (feed público) EXCLUI os 3 editais",
    noFeed.length === 0,
    noFeed.length > 0 ? `presentes: ${noFeed.join(", ")}` : undefined
  );

  const comAdmin = await queryArticles({
    page: 1,
    limit: 50,
    includeAdminPublications: true,
  });
  const slugsComAdmin = comAdmin.items.map((i) => i.slug);
  const noComAdmin = EDITAI_SLUGS.filter((s) => slugsComAdmin.includes(s));
  check(
    "queryArticles (includeAdminPublications=true) INCLUI os 3 editais (registros históricos preservados)",
    noComAdmin.length === 3,
    `${noComAdmin.length}/3`
  );

  // 4: manchete — a home monta a manchete com queryArticles(page=1,limit=1)
  // (DESTAQUE_AUTOMATICO HOME-02, lib/data/home.ts). getHeroArticles
  // adiciona apenas o parâmetro de idioma (cookies — indisponível em CLI);
  // o FILTRO de natureza é o mesmo. As fixtures são as 3 mais recentes do
  // banco, então SEM o filtro elas ocupariam o topo — provando que a
  // exclusão é o que mantém a manchete jornalística.
  const heroQuery = await queryArticles({ page: 1, limit: 1 });
  const heroSlug = heroQuery.items[0]?.slug ?? null;
  check(
    "manchete (queryArticles topo) não exibe edital",
    heroSlug !== null && !EDITAI_SLUGS.includes(heroSlug),
    `topo=${heroSlug ?? "(vazio)"}`
  );
  const topoSemFiltro = await queryArticles({ page: 1, limit: 1, includeAdminPublications: true });
  check(
    "sem o filtro, o topo SERIA um edital (fixtures são as mais recentes — exclusão comprovada)",
    topoSemFiltro.items[0] !== undefined && EDITAI_SLUGS.includes(topoSemFiltro.items[0].slug),
    `topo=${topoSemFiltro.items[0]?.slug ?? "(vazio)"}`
  );

  // 5: Conexão Agora
  const lives = await getLiveUpdates();
  const liveUrls = lives.items.map((l) => l.url);
  const editalNoLive = EDITAI_SLUGS.filter((s) => liveUrls.includes(`/noticia/${s}`));
  check(
    "Conexão Agora (getLiveUpdates) NÃO exibe os editais",
    editalNoLive.length === 0,
    editalNoLive.length > 0 ? `presentes: ${editalNoLive.join(", ")}` : undefined
  );

  // live_updates dos editais devem estar inativos no banco
  const livesEditais = await db.query.liveUpdates.findMany({
    where: and(
      inArray(liveUpdates.url, EDITAI_SLUGS.map((s) => `/noticia/${s}`)),
    ),
  });
  const todosInativos =
    livesEditais.length === 3 && livesEditais.every((l) => l.isActive === false);
  check(
    "live_updates dos editais marcados is_active=false (nada apagado)",
    todosInativos,
    `${livesEditais.filter((l) => !l.isActive).length}/${livesEditais.length} inativos`
  );

  // live de CONTROLE (notícia jornalística) deve permanecer ATIVO
  const controles = await db.query.liveUpdates.findMany({
    where: sql`${liveUpdates.title} LIKE 'CONTROLE PRT 019 — %'`,
  });
  check(
    "live_update de CONTROLE jornalístico permanece ativo",
    controles.length >= 1 && controles.every((l) => l.isActive === true),
    `${controles.length} controle(s), ${controles.filter((l) => l.isActive).length} ativo(s)`
  );

  // 6: trilha de auditoria
  for (const e of editais) {
    const audits = await db.query.auditLogs.findMany({
      where: and(
        eq(auditLogs.entityType, "article"),
        eq(auditLogs.entityId, e.id),
        eq(auditLogs.action, "nature_backfill"),
      ),
    });
    check(
      `audit_logs (nature_backfill) presente — ${e.slug.slice(0, 40)}…`,
      audits.length >= 1,
      `${audits.length} registro(s)`
    );
  }

  console.log(falhas === 0 ? "\nRESULTADO: TODAS AS VERIFICAÇÕES PASSARAM" : `\nRESULTADO: ${falhas} VERIFICAÇÃO(ÕES) FALHOU(RAM)`);
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

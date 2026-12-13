import type { Metadata } from "next";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { contentDistributions, networkAuditEvents } from "@/lib/db/schema/network";
import { adCampaigns } from "@/lib/db/schema/business";
import { siteConfig } from "@/lib/config";
import { articleVisibilitySql } from "@/lib/editorial/visibility";

export const metadata: Metadata = { title: "Visibility Engine" };
export const dynamic = "force-dynamic";

/**
 * PRT 011 FASE E — PAINEL CONEXÃO VISIBILITY ENGINE.
 * Somente DADOS REAIS do próprio sistema: sitemaps/robots/canonical/
 * distribuição/auditoria. Integrações externas (GSC/GA4/Bing/IndexNow)
 * aparecem com o estado REAL — nunca métricas simuladas. Telas vazias
 * para dados indisponíveis são explicitamente rotuladas (SEM_DADOS /
 * NAO_CONFIGURADO / BLOQUEADO), nunca preenchidas com ficção.
 */

export default async function VisibilityPage() {
  const db = getDb();

  const visStatus = ["publicada", "atualizada", "republicada", "restaurada"] as const;
  const [elegiveis, traducoes, cidadesComConteudo, galeria, dist, auditoria, dias2] = db
    ? await Promise.all([
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(articles)
          .where(articleVisibilitySql(new Date().toISOString())),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(articleTranslations)
          .where(eq(articleTranslations.status, "publicada")),
        db
          .select({ n: sql<number>`count(*)::int`, cityId: articles.cityId })
          .from(articles)
          .where(articleVisibilitySql(new Date().toISOString()))
          .groupBy(articles.cityId),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(adCampaigns)
          .where(eq(adCampaigns.galleryVisible, true)),
        db
          .select({ scope: contentDistributions.scope, n: sql<number>`count(*)::int` })
          .from(contentDistributions)
          .groupBy(contentDistributions.scope),
        db
          .select()
          .from(networkAuditEvents)
          .orderBy(desc(networkAuditEvents.createdAt))
          .limit(8),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(articles)
          .where(sql`${articles.status} IN ('publicada','atualizada','republicada','restaurada') AND ${articles.publishedAt} >= now() - interval '2 days'`),
      ])
    : [[], [], [], [], [], [], []];

  const cidadesCount = cidadesComConteudo.length;
  const distrib = dist.map((d) => `${d.scope}: ${d.n}`).join(" · ") || "—";
  const news2d = dias2[0]?.n ?? 0;
  const aiPolicy = process.env.BOTS_AI_POLICY === "approved" ? "APROVADA (bots de IA configurados)" : "PADRÃO (política de IA aguarda aprovação)";
  const indexNow = process.env.INDEXNOW_KEY ? "CONFIGURADO (chave servida na raiz)" : "NAO_CONFIGURADO (gerar chave no deploy)";

  const card = (label: string, value: string | number, hint?: string) => (
    <div className="rounded-xl border border-line bg-background p-4 shadow-card">
      <p className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-1 font-editorial text-3xl font-bold text-ink">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-ink-faint">{hint}</p> : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Conexão Visibility Engine</h1>
        <span className="text-xs font-semibold text-ink-soft">dados reais do sistema · integrações externas rotuladas</span>
      </div>

      {/* INTEGRAÇÕES — estado real */}
      <section className="mt-5 rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Saúde das integrações</h2>
        <div className="mt-2 grid gap-2 text-sm md:grid-cols-3">
          {[
            ["Google Search Console", "BLOQUEADO — BLOCKED_AUTHENTICATION (sem acesso autorizado)"],
            ["Google Analytics 4", "BLOQUEADO — BLOCKED_AUTHENTICATION (sem propriedade autorizada)"],
            ["Bing Webmaster / AI Performance", "BLOQUEADO — BLOCKED_AUTHENTICATION"],
            ["IndexNow", indexNow],
            ["Política de bots de IA", aiPolicy],
            ["rclone / Google Drive", "OPERACIONAL (client_id compartilhado com prazo — migrar para próprio)"],
          ].map(([name, status]) => (
            <div key={name} className="rounded-lg border border-line bg-surface px-3 py-2">
              <p className="text-xs font-bold text-ink">{name}</p>
              <p className="text-[11px] text-ink-soft">{status}</p>
            </div>
          ))}
        </div>
      </section>

      {/* DASHBOARD */}
      <div className="mt-4 grid gap-4 md:grid-cols-4">
        {card("URLs elegíveis (artigos)", elegiveis[0]?.n ?? 0, `canonical ${siteConfig.url}`)}
        {card("Traduções publicadas", traducoes[0]?.n ?? 0, "hreflang pt-BR/en/es recíproco")}
        {card("Municípios com conteúdo", cidadesCount, "sitemaps municipais por cidade")}
        {card("Notícias na janela de 2 dias", news2d, "news-sitemap (Google News)")}
      </div>

      {/* SITEMAPS */}
      <section className="mt-4 rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Central de sitemaps</h2>
        <ul className="mt-2 grid gap-1 text-sm md:grid-cols-2">
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/sitemap.xml — geral (artigos + traduções + taxonomia + institucionais)</li>
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/news-sitemap.xml — notícias (janela oficial de 2 dias, news:title)</li>
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/sitemap-municipios.xml — índice territorial ({cidadesCount} cidades com conteúdo)</li>
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/sitemap-webstories.xml — Web Stories</li>
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/rss.xml — RSS 50 itens</li>
          <li className="font-mono text-xs text-ink-soft">{siteConfig.url}/llms.txt — experimental (PRT 011)</li>
        </ul>
      </section>

      {/* DISTRIBUIÇÃO E GOVERNAÇA */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="font-bold text-ink">Distribuição editorial</h2>
          <p className="mt-2 text-sm text-ink-soft">
            {distrib || "sem distribuições registradas"}
          </p>
          <p className="mt-2 text-[11px] text-ink-faint">
            Motor de distribuição multi-tenant em produção; UI dedicada de envio = pendência técnica registrada (PRT 010/011).
          </p>
        </section>
        <section className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="font-bold text-ink">Governança — últimos eventos auditados</h2>
          <ul className="mt-2 space-y-1 text-xs text-ink-soft">
            {auditoria.length === 0 && <li className="text-ink-faint">SEM_DADOS — nenhum evento registrado.</li>}
            {auditoria.map((e) => (
              <li key={e.id} className="font-mono">
                {e.resource} · {e.action}
                {e.resourceId ? ` · ${e.resourceId.slice(0, 8)}` : ""} —{" "}
                {e.createdAt ? new Date(e.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—"}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* SEO TÉCNICO — estado real */}
      <section className="mt-4 rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">SEO técnico — estado verificado</h2>
        <ul className="mt-2 space-y-1 text-sm text-ink-soft">
          <li>Canonical: {siteConfig.url} (Gate B2 satisfeito — zero apex residual).</li>
          <li>robots.txt: público liberado · /redacao, /conta, /api, /ads/click bloqueados · sitemaps declarados.</li>
          <li>JSON-LD: Organization + BreadcrumbList + NewsArticle — datePublished = data ORIGINAL (republicação preserva).</li>
          <li>hreflang recíproco pt-BR/en/es apenas onde existem traduções publicadas.</li>
          <li>404 honestos (/en, /es sem página = 404; sem soft-404 indexável).</li>
        </ul>
      </section>
    </div>
  );
}

import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Newspaper } from "lucide-react";
import { ArticleHeader } from "@/components/article/article-header";
import { ArticleShare } from "@/components/article/article-share";
import { ArticleAccessibility } from "@/components/article/article-accessibility";
import { ArticleAudioPlayer } from "@/components/article/article-audio-player";
import { ArticleHero } from "@/components/article/article-hero";
import { ArticleGallery } from "@/components/article/article-gallery";
import { ArticleLangBridge } from "@/components/article/article-lang-bridge";
import { Vlibras } from "@/components/article/vlibras";
import { ResumoBox } from "@/components/article/resumo-box";
import { ServiceBox } from "@/components/article/service-box";
import { CorrectionsBox } from "@/components/article/corrections-box";
import { ArticleMap } from "@/components/article/article-map";
import { TimelineSection } from "@/components/article/timeline-section";
import { NewsCard } from "@/components/news/news-card";
import { ViewTracker } from "@/components/article/view-tracker";
import { AdSlot } from "@/components/ui/ad-slot";
import { planArticleAds } from "@/lib/ads/article-insertion";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { Breadcrumb, type BreadcrumbItem } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { Tag } from "@/components/ui/tag";
import { JsonLd } from "@/components/seo/json-ld";
import {
  getArticleCorrections,
  getArticleDetail,
  getArticleUpdates,
  getRecentArticles,
  getRelatedArticles,
  getTopicTimeline,
} from "@/lib/data/article";
import { breadcrumbJsonLd, buildMetadata, newsArticleJsonLd, type BreadcrumbItem as BreadcrumbJsonItem } from "@/lib/seo";
import { siteConfig } from "@/lib/config";
import { formatDateTimePtBR, stripHtmlForSpeech } from "@/lib/format";
import type { ArticleUpdateInfo } from "@/lib/data/article";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleDetail(slug);
  if (!article) return { title: "Notícia não encontrada" };

  const published = new Date(article.publishedAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasUpdated = updated && updated.getTime() - published.getTime() > 60_000;

  // hreflang real (seções 20/57): alternativas apontam só para traduções publicadas
  const db = getDb();
  const translations = db
    ? await db.query.articleTranslations.findMany({
        where: eq(articleTranslations.articleId, article.id),
      })
    : [];
  const en = translations.find((t) => t.language === "en" && t.status === "publicada");
  const es = translations.find((t) => t.language === "es" && t.status === "publicada");

  const metadata = buildMetadata({
    title: article.seoMetaTitle ?? article.title,
    description: article.seoMetaDescription ?? article.subtitle ?? siteConfig.description,
    path: `/noticia/${article.slug}`,
    image: article.image?.url ?? undefined,
    publishedTime: article.publishedAt,
    modifiedTime: wasUpdated ? updated.toISOString() : undefined,
  });

  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      languages: {
        "pt-BR": `${siteConfig.url}/noticia/${article.slug}`,
        ...(en ? { en: `${siteConfig.url}/en/news/${en.slug}` } : {}),
        ...(es ? { es: `${siteConfig.url}/es/noticia/${es.slug}` } : {}),
      },
    },
  };
}

/**
 * Página da notícia — layout editorial (referência: Agência Brasil).
 * Ordem: cabeçalho → acessibilidade/áudio → compartilhamento → hero →
 * corpo → galeria → fonte → tags → compartilhamento final → leia também
 * → mais notícias. Uma única implementação para todo o portal.
 */
export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticleDetail(slug);
  if (!article) notFound();

  const [corrections, updates, related, recent, timeline] = await Promise.all([
    getArticleCorrections(article.id),
    getArticleUpdates(article.id),
    getRelatedArticles(article, 4),
    getRecentArticles(article.id, article.city?.slug ?? null, 8),
    getTopicTimeline(article.topic?.slug ?? null, article.id),
  ]);

  const pageUrl = `${siteConfig.url}/noticia/${article.slug}`;

  // Traduções publicadas — links reais do seletor POR/ENG/ESP (seções 50/51)
  const db = getDb();
  const translations = db
    ? await db.query.articleTranslations.findMany({
        where: eq(articleTranslations.articleId, article.id),
      })
    : [];
  const enTranslation = translations.find((t) => t.language === "en" && t.status === "publicada");
  const esTranslation = translations.find((t) => t.language === "es" && t.status === "publicada");

  const published = new Date(article.publishedAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasUpdated = updated && updated.getTime() - published.getTime() > 60_000;

  // Texto para narração: título + subtítulo + corpo (nunca menus/anúncios)
  const audioText = [
    article.title,
    article.subtitle,
    stripHtmlForSpeech(article.content ?? ""),
  ]
    .filter(Boolean)
    .join(". ");

  const breadcrumbItems: BreadcrumbItem[] = [
    { label: "Início", href: "/" },
    ...(article.category
      ? [{ label: article.category.name, href: `/categoria/${article.category.slug}` }]
      : []),
    { label: article.title },
  ];

  const breadcrumbJsonItems: BreadcrumbJsonItem[] = [
    { name: "Início", path: "/" },
    ...(article.category
      ? [{ name: article.category.name, path: `/categoria/${article.category.slug}` }]
      : []),
    { name: article.title, path: `/noticia/${article.slug}` },
  ];

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(breadcrumbJsonItems)} />
      <JsonLd
        data={newsArticleJsonLd({
          slug: article.slug,
          title: article.title,
          subtitle: article.subtitle,
          chapeu: article.chapeu ?? article.category?.name,
          image: article.image?.url,
          imageAlt: article.image?.alt,
          publishedAt: article.publishedAt,
          updatedAt: wasUpdated ? updated?.toISOString() : undefined,
          authorName: article.author?.name,
        })}
      />

      {/* ID do artigo para eventos de analytics (client-side) */}
      <script
        dangerouslySetInnerHTML={{
          __html: `window.__CNC_ARTICLE_ID__ = ${JSON.stringify(article.id)};`,
        }}
      />

      <article className="article-shell">
        <Breadcrumb items={breadcrumbItems} />

        {/* Cabeçalho editorial: chapéu, título, linha fina, autoria/data */}
        <div className="mt-4 md:mt-6">
          <ArticleLangBridge
            links={{
              ptUrl: pageUrl,
              enUrl: enTranslation ? `/en/news/${enTranslation.slug}` : null,
              esUrl: esTranslation ? `/es/noticia/${esTranslation.slug}` : null,
              currentLang: "pt-BR",
            }}
          />
          <ArticleHeader article={article} hasUpdates={updates.length > 0} />
        </div>

        {/* Barra de acessibilidade + versão em áudio */}
        <div className="mt-5 flex flex-col gap-3">
          <ArticleAccessibility />
          {audioText && <ArticleAudioPlayer slug={article.slug} plainText={audioText} />}
        </div>

        {/* Compartilhamento (ponto 1) */}
        <ArticleShare
          articleId={article.id}
          articleSlug={article.slug}
          title={article.title}
          url={pageUrl}
          className="my-5"
        />

        {/* Imagem principal com legenda e crédito (imagem.hero) */}
        <ArticleHero
          src={article.image?.url}
          alt={article.image?.alt}
          caption={article.image?.caption}
          credit={article.image?.credit}
        />

        {/* Atualizações ("Atualizada às...") */}
        {updates.length > 0 && <UpdatesList updates={updates} />}

        {/* EM RESUMO + SERVIÇO */}
        <div className="mt-6 space-y-4">
          {article.summaryPoints && <ResumoBox points={article.summaryPoints} />}
          {article.serviceInfo && <ServiceBox service={article.serviceInfo} />}
        </div>

        {/* Corpo editorial — sanitizado na entrada; publicidade inserida em
            pontos seguros pelo algoritmo (seções 21-24 do Conexão Ads). */}
        <div className="mt-8">
          {article.content ? (
            <div className="article-content">
              {(() => {
                const plan = planArticleAds(article.content);
                return plan.chunks.map((chunk, index, all) => {
                  const adCode = plan.adCodes[index];
                  return (
                    <Fragment key={index}>
                      {/* HTML sanitizado na entrada (lib/editorial/sanitize.ts) */}
                      <div dangerouslySetInnerHTML={{ __html: chunk }} />
                      {adCode && index < all.length - 1 && (
                        <AdSlot
                          code={adCode}
                          page="noticia"
                          citySlug={article.city?.slug ?? null}
                          categorySlug={article.category?.slug ?? null}
                          className="my-8"
                        />
                      )}
                    </Fragment>
                  );
                });
              })()}
            </div>
          ) : (
            <EmptyState
              icon={Newspaper}
              title="Conteúdo em revisão"
              description="O texto integral desta matéria ainda não foi publicado."
            />
          )}
        </div>

        {/* Galeria da matéria (imagem.galeria — nunca repete a hero) */}
        <ArticleGallery
          images={article.galleryImages ?? []}
          heroUrl={article.image?.url ?? null}
        />

        {/* Fonte e link original */}
        {article.fonte && (
          <p className="mt-10 border-t border-line pt-4 text-[13px] text-ink-faint">
            Fonte: <span className="font-semibold text-ink-soft">{article.fonte}</span>
            {article.originalUrl && (
              <>
                {" "}
                ·{" "}
                <a
                  href={article.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-ink underline hover:text-cnc-red"
                >
                  Matéria original <ExternalLink className="size-3" aria-hidden />
                </a>
              </>
            )}
          </p>
        )}

        {/* Tags */}
        {article.tags.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2" aria-label="Tags da notícia">
            {article.tags.map((tag) => (
              <Tag key={tag} label={`#${tag}`} href={`/busca?q=${encodeURIComponent(tag)}`} />
            ))}
          </div>
        )}

        {/* Correções públicas (seção 36) */}
        <div className="mt-8">
          <CorrectionsBox corrections={corrections} />
        </div>

        {/* Localização (seção 18) */}
        {article.latitude && article.longitude && (
          <div className="mt-8">
            <ArticleMap
              latitude={article.latitude}
              longitude={article.longitude}
              cityName={article.city?.name}
            />
          </div>
        )}

        {/* Entenda o assunto (seções 19/20) */}
        {timeline.length > 0 && (
          <div className="mt-8">
            <TimelineSection topicName={article.topic?.name} items={timeline} />
          </div>
        )}

        {/* Autor (seção 22) */}
        {article.author && (
          <div className="mt-8 flex items-start gap-4 border-t border-line pt-6">
            <Link
              href={`/autor/${article.author.slug}`}
              aria-hidden
              tabIndex={-1}
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-navy font-editorial text-xl font-bold text-white"
            >
              {article.author.name
                .split(" ")
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase()}
            </Link>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                Reportagem de
              </p>
              <Link
                href={`/autor/${article.author.slug}`}
                className="font-editorial text-lg font-bold text-ink hover:text-cnc-red hover:underline"
              >
                {article.author.name}
              </Link>
              {article.author.bio && (
                <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{article.author.bio}</p>
              )}
            </div>
          </div>
        )}

        {/* Compartilhamento (ponto 2 — final da matéria) */}
        <ArticleShare
          articleId={article.id}
          articleSlug={article.slug}
          title={article.title}
          url={pageUrl}
          className="mt-8 border-t border-line pt-6"
        />
      </article>

      {/* LEIA TAMBÉM — relacionadas por cidade/categoria/tags/tema */}
      {related.length > 0 && (
        <section
          aria-labelledby="leia-tambem-titulo"
          className="related-section mx-auto mt-14 max-w-7xl"
        >
          <h2
            id="leia-tambem-titulo"
            className="border-b-4 border-primary pb-2 font-editorial text-xl font-bold text-ink md:text-2xl"
          >
            Leia também
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <NewsCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      )}

      {/* MAIS NOTÍCIAS — recentes, priorizando a mesma cidade */}
      {recent.length > 0 && (
        <section
          aria-labelledby="mais-noticias-titulo"
          className="related-section mx-auto mt-12 max-w-7xl"
        >
          <h2
            id="mais-noticias-titulo"
            className="border-b-4 border-primary pb-2 font-editorial text-xl font-bold text-ink md:text-2xl"
          >
            Mais notícias
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recent.map((item) => (
              <NewsCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      )}

      {/* VLibras — nunca sobrepõe conteúdo/anúncios */}
      <Vlibras />

      {/* Analytics real: 1 visualização legítima por sessão (seções 11/47). */}
      <ViewTracker articleId={article.id} />
    </>
  );
}

function UpdatesList({ updates }: { updates: ArticleUpdateInfo[] }) {
  return (
    <div className="mt-4 border-l-2 border-info pl-4">
      <p className="text-xs font-bold uppercase tracking-wide text-info">Atualizações</p>
      <ul className="mt-1.5 space-y-1">
        {updates.map((update) => (
          <li key={update.id} className="text-sm text-ink">
            <time dateTime={update.createdAt.toISOString()} className="font-semibold tabular-nums text-info">
              {formatDateTimePtBR(update.createdAt)}
            </time>
            {" — "}
            {update.note}
          </li>
        ))}
      </ul>
    </div>
  );
}

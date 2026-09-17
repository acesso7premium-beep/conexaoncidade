import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Newspaper } from "lucide-react";
import { ArticleHeader } from "@/components/article/article-header";
import { ArticleShare } from "@/components/article/article-share";
import { ResumoBox } from "@/components/article/resumo-box";
import { ServiceBox } from "@/components/article/service-box";
import { CorrectionsBox } from "@/components/article/corrections-box";
import { ArticleMap } from "@/components/article/article-map";
import { TimelineSection } from "@/components/article/timeline-section";
import { RelatedSection } from "@/components/article/related-section";
import { NewsImage } from "@/components/news/news-image";
import { ViewTracker } from "@/components/article/view-tracker";
import { Breadcrumb, type BreadcrumbItem } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { Tag } from "@/components/ui/tag";
import { JsonLd } from "@/components/seo/json-ld";
import {
  getArticleCorrections,
  getArticleDetail,
  getArticleUpdates,
  getRelatedArticles,
  getTopicTimeline,
} from "@/lib/data/article";
import { breadcrumbJsonLd, buildMetadata, newsArticleJsonLd, type BreadcrumbItem as BreadcrumbJsonItem } from "@/lib/seo";
import { siteConfig } from "@/lib/config";
import { formatDateTimePtBR } from "@/lib/format";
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

  return buildMetadata({
    title: article.seoMetaTitle ?? article.title,
    description: article.seoMetaDescription ?? article.subtitle ?? siteConfig.description,
    path: `/noticia/${article.slug}`,
    image: article.image?.url ?? undefined,
    publishedTime: article.publishedAt,
    modifiedTime: wasUpdated ? updated.toISOString() : undefined,
  });
}

/** Página da notícia — template editorial completo (seções 14–21). */
export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticleDetail(slug);
  if (!article) notFound();

  const [corrections, updates, related, timeline] = await Promise.all([
    getArticleCorrections(article.id),
    getArticleUpdates(article.id),
    getRelatedArticles(article, 4),
    getTopicTimeline(article.topic?.slug ?? null, article.id),
  ]);

  const pageUrl = `${siteConfig.url}/noticia/${article.slug}`;
  const published = new Date(article.publishedAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasUpdated = updated && updated.getTime() - published.getTime() > 60_000;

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

      <div className="mx-auto max-w-4xl">
        <Breadcrumb items={breadcrumbItems} />

        <div className="mt-4 md:mt-6">
          <ArticleHeader article={article} hasUpdates={updates.length > 0} />
        </div>

        <ArticleShare
          articleId={article.id}
          articleSlug={article.slug}
          title={article.title}
          url={pageUrl}
          className="my-4"
        />

        {/* Imagem principal com crédito e legenda (seção 14) */}
        {article.image && (
          <figure className="mt-2">
            <NewsImage
              src={article.image.url}
              alt={article.image.alt}
              priority
              className="aspect-[16/9] rounded-xl"
              sizes="(max-width: 896px) 100vw, 896px"
            />
            {(article.image.caption || article.image.credit) && (
              <figcaption className="mt-2 text-xs text-ink-faint">
                {article.image.caption && <span>{article.image.caption} </span>}
                {article.image.credit && <span>Crédito: {article.image.credit}</span>}
              </figcaption>
            )}
          </figure>
        )}

        {/* Galeria da matéria (imagem.galeria do formato editorial) */}
        {article.galleryImages && article.galleryImages.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3" aria-label="Galeria da notícia">
            {article.galleryImages.map((image, index) => (
              <figure key={index} className="group">
                <NewsImage
                  src={image.url}
                  alt={image.alt ?? `Imagem ${index + 1} da galeria`}
                  className="aspect-[4/3] rounded-lg"
                  sizes="(max-width: 640px) 50vw, 33vw"
                />
                {(image.credit || image.alt) && (
                  <figcaption className="mt-1 text-[11px] text-ink-faint">
                    {image.alt && <span>{image.alt}</span>}
                    {image.credit && <span> · Crédito: {image.credit}</span>}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        )}

        {/* Atualizações ("Atualizada às...") */}
        {updates.length > 0 && <UpdatesList updates={updates} />}

        {/* EM RESUMO + SERVIÇO */}
        <div className="mt-6 space-y-4">
          {article.summaryPoints && <ResumoBox points={article.summaryPoints} />}
          {article.serviceInfo && <ServiceBox service={article.serviceInfo} />}
        </div>

        {/* Conteúdo integral — sanitizado na entrada, nunca alterado no render (seção 15) */}
        <div className="mt-6">
          {article.content ? (
            <div
              className="article-content"
              // HTML sanitizado na entrada (lib/editorial/sanitize.ts, allowlist seção 15)
              dangerouslySetInnerHTML={{ __html: article.content }}
            />
          ) : (
            <EmptyState
              icon={Newspaper}
              title="Conteúdo em revisão"
              description="O texto integral desta matéria ainda não foi publicado."
            />
          )}
        </div>

        {/* Fonte e link original */}
        {article.fonte && (
          <p className="mt-8 border-t border-line pt-4 text-xs text-ink-faint">
            Fonte: <span className="font-semibold text-ink-soft">{article.fonte}</span>
            {article.originalUrl && (
              <>
                {" "}
                ·{" "}
                <a
                  href={article.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary-dark hover:underline"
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
          <div className="mt-8 flex items-start gap-4 rounded-xl border border-line bg-surface p-4 md:p-5">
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
                className="font-editorial text-lg font-bold text-ink hover:text-primary-dark hover:underline"
              >
                {article.author.name}
              </Link>
              {article.author.bio && (
                <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{article.author.bio}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Matérias relacionadas (seção 21) */}
      <div className="mx-auto mt-12 max-w-7xl">
        <RelatedSection articles={related} />
      </div>

      {/* Analytics real: 1 visualização legítima por sessão (seções 11/47). */}
      <ViewTracker articleId={article.id} />
    </>
  );
}

function UpdatesList({ updates }: { updates: ArticleUpdateInfo[] }) {
  return (
    <div className="mt-4 rounded-lg border border-info/40 bg-info/5 px-4 py-3">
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

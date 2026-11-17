import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, and } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleTranslations } from "@/lib/db/schema/distribution";
import { ArticleShare } from "@/components/article/article-share";
import { ArticleAccessibility } from "@/components/article/article-accessibility";
import { ArticleAudioPlayer } from "@/components/article/article-audio-player";
import { ArticleHero } from "@/components/article/article-hero";
import { LanguageSwitcher } from "@/components/article/language-switcher";
import { formatDateTimePtBR } from "@/lib/format";
import { siteConfig } from "@/lib/config";
import { JsonLd } from "@/components/seo/json-ld";

export const revalidate = 300;

const LANG_CONFIG = {
  en: {
    label: "English",
    dirLabel: "news",
    byline: "Conexão na Cidade Newsroom",
    published: "Published",
    reading: "min read",
    locale: "en",
  },
  es: {
    label: "Español",
    dirLabel: "noticia",
    byline: "Redacción Conexão na Cidade",
    published: "Publicado",
    reading: "min de lectura",
    locale: "es",
  },
} as const;

export type TranslationLang = keyof typeof LANG_CONFIG;

export async function translatedArticleMetadata(
  lang: TranslationLang,
  slug: string
): Promise<Metadata> {
  const translation = await getTranslation(lang, slug);
  if (!translation) return { title: "Notícia não encontrada" };
  const cfg = LANG_CONFIG[lang];
  const sibling = await getSiblingTranslation(
    translation.articleId,
    lang === "en" ? "es" : "en"
  );
  return {
    title: translation.seoTitle ?? translation.title,
    description: translation.seoDescription ?? translation.summary ?? undefined,
    alternates: {
      canonical: `${siteConfig.url}/${lang}/${cfg.dirLabel}/${translation.slug}`,
      languages: {
        "pt-BR": `${siteConfig.url}/noticia/${translation.articleSlug}`,
        [lang]: `${siteConfig.url}/${lang}/${cfg.dirLabel}/${translation.slug}`,
        ...(sibling
          ? {
              [sibling.language]: `${siteConfig.url}/${sibling.language}/${LANG_CONFIG[sibling.language as TranslationLang].dirLabel}/${sibling.slug}`,
            }
          : {}),
      },
    },
    openGraph: {
      title: translation.title,
      description: translation.summary ?? undefined,
      url: `${siteConfig.url}/${lang}/${cfg.dirLabel}/${translation.slug}`,
      locale: lang === "en" ? "en_US" : "es_ES",
      siteName: siteConfig.name,
      images: translation.image ? [{ url: translation.image }] : undefined,
      type: "article",
    },
  };
}

/** Tradução irmã do mesmo artigo — hreflang simétrico entre EN e ES. */
async function getSiblingTranslation(articleId: string, lang: TranslationLang) {
  const db = getDb();
  if (!db) return null;
  const row = await db.query.articleTranslations.findFirst({
    where: and(eq(articleTranslations.language, lang), eq(articleTranslations.articleId, articleId)),
  });
  return row && row.status === "publicada" ? row : null;
}

async function getTranslation(lang: TranslationLang, slug: string) {
  const db = getDb();
  if (!db) return null;
  const row = await db.query.articleTranslations.findFirst({
    where: and(eq(articleTranslations.language, lang), eq(articleTranslations.slug, slug)),
  });
  if (!row || row.status !== "publicada") return null;
  const article = await db.query.articles.findFirst({
    where: eq(articles.id, row.articleId),
    with: { city: true, category: true },
  });
  if (!article) return null;
  return {
    ...row,
    articleSlug: article.slug,
    articleTitle: article.title,
    publishedAt: (article.originalPublishedAt ?? article.publishedAt ?? article.createdAt).toISOString(),
    updatedAt: article.updatedAt,
    image: article.imageHero ?? article.imageCard,
    imageAlt: article.imageAlt,
    imageCredit: article.imageCredit,
    cityName: article.city?.name ?? null,
  };
}

export async function TranslatedArticle({
  lang,
  slug,
}: {
  lang: TranslationLang;
  slug: string;
}) {
  const cfg = LANG_CONFIG[lang];
  const translation = await getTranslation(lang, slug);
  if (!translation) notFound();

  const url = `${siteConfig.url}/${lang}/${cfg.dirLabel}/${translation.slug}`;
  const ptUrl = `${siteConfig.url}/noticia/${translation.articleSlug}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          headline: translation.title,
          ...(translation.summary ? { description: translation.summary } : {}),
          url,
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
          inLanguage: lang === "en" ? "en" : "es",
          datePublished: translation.publishedAt,
          ...(translation.updatedAt
            ? { dateModified: translation.updatedAt }
            : {}),
          ...(translation.image
            ? { image: { "@type": "ImageObject", url: translation.image } }
            : {}),
          // Sem author: a tradução não carrega autoria e nunca se inventa autor.
          publisher: {
            "@type": "NewsMediaOrganization",
            name: siteConfig.name,
            url: siteConfig.url,
            logo: { "@type": "ImageObject", url: `${siteConfig.url}/icon.png` },
          },
        }}
      />

      <article className="article-shell">
        <LanguageSwitcher currentLang={lang} ptUrl={ptUrl} enUrl={null} esUrl={null} />
        <header>
          <div className="mt-4 flex flex-wrap items-center gap-x-2 text-[13px] font-bold uppercase tracking-[0.12em]">
            {translation.cityName && (
              <Link href="/" className="text-cnc-red hover:underline">
                {translation.cityName}
              </Link>
            )}
            <span className="text-ink-faint">{cfg.label}</span>
          </div>
          <h1 className="mt-3 font-editorial text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.12] tracking-tight text-ink">
            {translation.title}
          </h1>
          {translation.subtitle && (
            <p className="mt-4 max-w-3xl font-editorial text-[clamp(1.15rem,2vw,1.5rem)] leading-relaxed text-ink-soft">
              {translation.subtitle}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px] text-ink-soft">
            <span>
              <span className="font-semibold text-ink">{cfg.byline}</span>
            </span>
            <time dateTime={translation.publishedAt}>
              {formatDateTimePtBR(translation.publishedAt)}
            </time>
            <span>{cfg.published} · {translation.title.length > 120 ? "3" : "2"} {cfg.reading}</span>
          </div>
        </header>

        <div className="mt-5">
          <ArticleAccessibility />
        </div>
        {translation.content && (
          <div className="mt-5">
            <ArticleAudioPlayer slug={`${lang}-${translation.slug}`} plainText={`${translation.title}. ${translation.subtitle ?? ""} ${translation.content}`} />
          </div>
        )}

        <ArticleShare
          articleId={translation.articleId}
          articleSlug={translation.articleSlug}
          title={translation.title}
          url={url}
          className="my-5"
        />

        <ArticleHero
          src={translation.image}
          alt={translation.imageAlt}
          credit={translation.imageCredit}
        />

        {translation.content ? (
          <div
            className="article-content mt-8"
            dangerouslySetInnerHTML={{ __html: translation.content }}
          />
        ) : (
          <p className="mt-8 text-ink-soft">
            <Link href={ptUrl} className="font-semibold text-ink underline hover:text-cnc-red">
              {lang === "en" ? "Read the full article in Portuguese" : "Lea la noticia completa en portugués"}
            </Link>
          </p>
        )}

        <p className="mt-8 border-t border-line pt-4 text-[13px] text-ink-faint">
          {lang === "en"
            ? `Translated from the original: `
            : `Traducción del original: `}
          <Link href={ptUrl} className="font-semibold text-ink underline hover:text-cnc-red">
            {translation.articleTitle}
          </Link>
        </p>

        <ArticleShare
          articleId={translation.articleId}
          articleSlug={translation.articleSlug}
          title={translation.title}
          url={url}
          className="mt-8 border-t border-line pt-6"
        />
      </article>
    </>
  );
}

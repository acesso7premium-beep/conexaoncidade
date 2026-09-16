import type { Metadata } from "next";
import { siteConfig } from "@/lib/config";

/**
 * SEO centralizado — ver docs/SEO.md.
 * JSON-LD somente com schema compatível com o conteúdo real
 * (nunca schema enganoso para tentar rich result).
 */

interface BuildMetadataArgs {
  title?: string;
  description?: string;
  path: string;
  image?: string;
  publishedTime?: string;
  modifiedTime?: string;
}

export function buildMetadata({
  title,
  description,
  path,
  image,
  publishedTime,
  modifiedTime,
}: BuildMetadataArgs): Metadata {
  const canonical = `${siteConfig.url}${path}`;
  return {
    title,
    description: description ?? siteConfig.description,
    alternates: { canonical },
    openGraph: {
      title: title ?? siteConfig.name,
      description: description ?? siteConfig.description,
      url: canonical,
      siteName: siteConfig.name,
      locale: "pt_BR",
      type: publishedTime ? "article" : "website",
      ...(image ? { images: [{ url: image }] } : {}),
      ...(publishedTime ? { publishedTime, modifiedTime } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: title ?? siteConfig.name,
      description: description ?? siteConfig.description,
    },
  };
}

/** JSON-LD da organização — usado uma única vez no layout público. */
export function organizationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    name: siteConfig.name,
    url: siteConfig.url,
    slogan: siteConfig.slogan,
    logo: { "@type": "ImageObject", url: `${siteConfig.url}/icon.svg` },
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

/** BreadcrumbList — pares visível (Breadcrumb) e estruturado (JSON-LD). */
export function breadcrumbJsonLd(items: BreadcrumbItem[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${siteConfig.url}${item.path}`,
    })),
  };
}

/** NewsArticle — usado na página da notícia (Fase 5). */
export function newsArticleJsonLd(article: {
  slug: string;
  title: string;
  subtitle?: string | null;
  chapeu?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  publishedAt: string;
  updatedAt?: string | null;
  authorName?: string | null;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    ...(article.subtitle ? { description: article.subtitle } : {}),
    ...(article.chapeu ? { articleSection: article.chapeu } : {}),
    url: `${siteConfig.url}/noticia/${article.slug}`,
    datePublished: article.publishedAt,
    ...(article.updatedAt ? { dateModified: article.updatedAt } : {}),
    ...(article.image
      ? {
          image: {
            "@type": "ImageObject",
            url: article.image,
            ...(article.imageAlt ? { caption: article.imageAlt } : {}),
          },
        }
      : {}),
    ...(article.authorName
      ? {
          author: {
            "@type": "Person",
            name: article.authorName,
          },
        }
      : {}),
    publisher: {
      "@type": "NewsMediaOrganization",
      name: siteConfig.name,
      url: siteConfig.url,
    },
  };
}

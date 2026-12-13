import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq, asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { webstories, webstorySlides } from "@/lib/db/schema/media";
import { StoryPlayer } from "@/components/article/story-player";
import { JsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/lib/config";

export const revalidate = 300;

/** PÁGINA PÚBLICA DA WEB STORY (seções 2-12) — URL própria, SEO, indexável. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const story = await getStory(slug);
  if (!story) return { title: "Web Story não encontrada" };

  const url = `${siteConfig.url}/webstories/${story.slug}`;
  return {
    title: `${story.title} — Web Story`,
    description: `Web Story da notícia: ${story.title}`,
    alternates: {
      canonical: url,
      ...(story.articleSlug
        ? { languages: { "pt-BR": `${siteConfig.url}/noticia/${story.articleSlug}` } }
        : {}),
    },
    openGraph: {
      title: story.title,
      description: `Web Story da notícia: ${story.title}`,
      url,
      siteName: siteConfig.name,
      type: "article",
      images: story.image ? [{ url: story.image }] : undefined,
      ...(story.publishedAt ? { publishedTime: story.publishedAt } : {}),
    },
    twitter: { card: "summary_large_image", title: story.title },
    publisher: siteConfig.name,
    other: {
      "datePublished": story.publishedAt ?? "",
      "dateModified": story.publishedAt ?? "",
    },
  };
}

async function getStory(slug: string) {
  const db = getDb();
  if (!db) return null;
  const story = await db.query.webstories.findFirst({
    where: eq(webstories.slug, slug),
    with: { article: true },
  });
  if (!story || story.status !== "publicada") return null;
  const slides = await db.query.webstorySlides.findMany({
    where: eq(webstorySlides.webstoryId, story.id),
    orderBy: [asc(webstorySlides.position)],
  });
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    publishedAt: story.publishedAt?.toISOString() ?? null,
    articleId: story.article?.id ?? "",
    articleSlug: story.article?.slug ?? null,
    image: slides.find((s) => s.imageUrl)?.imageUrl ?? story.article?.imageHero ?? null,
    slides: slides.map((s) => ({
      id: s.id,
      imageUrl: s.imageUrl,
      text: s.text ?? "",
      linkUrl: s.linkUrl,
    })),
  };
}

export default async function WebStoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const story = await getStory(slug);
  if (!story) notFound();

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          headline: story.title,
          url: `${siteConfig.url}/webstories/${story.slug}`,
          ...(story.image ? { image: { "@type": "ImageObject", url: story.image } } : {}),
          publisher: { "@type": "Organization", name: siteConfig.name },
          ...(story.publishedAt ? { datePublished: story.publishedAt } : {}),
        }}
      />
      <div className="mx-auto max-w-7xl px-4 py-6">
        <StoryPlayer
          slides={story.slides}
          title={story.title}
          articleUrl={
            story.articleSlug
              ? `${siteConfig.url}/noticia/${story.articleSlug}`
              : `${siteConfig.url}/`
          }
          articleId={story.articleId}
        />
      </div>
    </>
  );
}

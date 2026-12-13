import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TranslatedArticle, translatedArticleMetadata } from "@/components/article/translated-article";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const metadata = await translatedArticleMetadata("es", slug);
  if (metadata.title === "Notícia não encontrada") notFound();
  return metadata;
}

export default async function EsNoticiaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TranslatedArticle lang="es" slug={slug} />;
}

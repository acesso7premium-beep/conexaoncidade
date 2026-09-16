import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";
import { getCityBySlug } from "@/lib/config";

/** Editoria dentro de uma cidade: /cotia/saude (Fase 6). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string; categoria: string }>;
}): Promise<Metadata> {
  const { cidade, categoria } = await params;
  const city = getCityBySlug(cidade);
  return { title: city ? `${categoria} em ${city.name}` : "Editoria na cidade" };
}

export default async function Page({
  params,
}: {
  params: Promise<{ cidade: string; categoria: string }>;
}) {
  const { cidade, categoria } = await params;
  const city = getCityBySlug(cidade);
  if (!city) notFound();
  return (
    <PagePlaceholder
      title={`${categoria} em ${city.name}`}
      description={`Notícias da editoria "${categoria}" em ${city.name}.`}
      phase="Fase 6"
      icon={FolderOpen}
    />
  );
}

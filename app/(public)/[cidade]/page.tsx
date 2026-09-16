import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";
import { getCityBySlug } from "@/lib/config";

/** Página da cidade — cobertura hiperlocal (Fase 6). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string }>;
}): Promise<Metadata> {
  const { cidade } = await params;
  const city = getCityBySlug(cidade);
  return {
    title: city ? `Notícias de ${city.name}` : "Cidade",
    description: city
      ? `Notícias, serviços e agenda de ${city.name} (${city.state}).`
      : undefined,
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ cidade: string }>;
}) {
  const { cidade } = await params;
  const city = getCityBySlug(cidade);
  if (!city) notFound();
  return (
    <PagePlaceholder
      title={city.name}
      description={`Todas as notícias, serviços, agenda e utilidade pública de ${city.name}, com priorização por "Minha Cidade".`}
      phase="Fase 6"
      icon={MapPin}
    />
  );
}

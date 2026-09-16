import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cloud } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";
import { getCityBySlug } from "@/lib/config";

/** Página de previsão do tempo por cidade — Fase 3 (WeatherProvider). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string }>;
}): Promise<Metadata> {
  const { cidade } = await params;
  const city = getCityBySlug(cidade);
  return { title: `Tempo em ${city?.name ?? cidade}` };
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
      title={`Tempo em ${city.name}`}
      description="Previsão detalhada fornecida pela camada WeatherProvider — sem acoplamento a fornecedor."
      phase="Fase 3"
      icon={Cloud}
    />
  );
}

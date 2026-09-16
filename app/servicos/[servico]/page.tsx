import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shapes } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";
import { serviceItems } from "@/lib/config";

/** Página de serviço individual — Fase 11. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ servico: string }>;
}): Promise<Metadata> {
  const { servico } = await params;
  const service = serviceItems.find((s) => s.slug === servico);
  return { title: service?.name ?? "Serviço" };
}

export default async function Page({
  params,
}: {
  params: Promise<{ servico: string }>;
}) {
  const { servico } = await params;
  const service = serviceItems.find((s) => s.slug === servico);
  if (!service) notFound();
  return (
    <PagePlaceholder
      title={service.name}
      description={`Conteúdo estruturado e administrado pela redação para o serviço "${servico}".`}
      phase="Fase 11"
      icon={Shapes}
    />
  );
}

import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Autor" };

/** Página do autor — foto, bio, redes e matérias publicadas (Fase 5). */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <PagePlaceholder
      title="Página do autor"
      description={`Perfil com foto, biografia, redes sociais e matérias publicadas — autor "${slug}".`}
      phase="Fase 5"
      icon={UserRound}
    />
  );
}

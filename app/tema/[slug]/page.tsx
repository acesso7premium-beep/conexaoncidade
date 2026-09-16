import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Tema" };

/**
 * Página de tema — linha do tempo do assunto com as matérias
 * correspondentes e botão "Acompanhar assunto" (Fases 6 e 20).
 */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <PagePlaceholder
      title="Entenda o assunto"
      description={`Linha do tempo com todas as matérias do tema "${slug}" e o botão "Acompanhar assunto" para quem tem Conexão ID.`}
      phase="Fase 6"
      icon={Lightbulb}
    />
  );
}

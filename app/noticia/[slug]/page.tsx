import type { Metadata } from "next";
import { Newspaper } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Notícia" };

/** Página da notícia — template editorial completo entra na Fase 5. */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <PagePlaceholder
      title="Página da notícia"
      description={`Template editorial completo (breadcrumb, chapéu, autor, compartilhamento, EM RESUMO, serviço, mapa, correções e matérias relacionadas) para a notícia "${slug}".`}
      phase="Fase 5"
      icon={Newspaper}
    />
  );
}

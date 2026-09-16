import type { Metadata } from "next";
import { FolderOpen } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Categoria" };

/** Página de categoria/editoria — Fase 6. */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <PagePlaceholder
      title="Editoria"
      description={`Notícias da editoria "${slug}" com filtros por cidade e período.`}
      phase="Fase 6"
      icon={FolderOpen}
    />
  );
}

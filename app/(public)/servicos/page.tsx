import type { Metadata } from "next";
import { Shapes } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Serviços para você" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Serviços para você"
      description="Empregos, concursos, saúde, trânsito, educação, eventos, documentos, benefícios e cursos."
      phase="Fase 11"
      icon={Shapes}
    />
  );
}

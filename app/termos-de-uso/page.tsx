import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Termos de Uso"
      description="Condições de uso do Portal Conexão na Cidade."
      phase="Fase 10"
      icon={FileText}
    />
  );
}

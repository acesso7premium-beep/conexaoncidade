import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Contato" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Contato"
      description="Fale com a redação do Portal Conexão na Cidade."
      phase="Fase 8"
      icon={Mail}
    />
  );
}

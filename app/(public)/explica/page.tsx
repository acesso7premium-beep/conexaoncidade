import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Conexão Explica" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Conexão Explica"
      description="Temas complexos explicados de forma clara: Tarifa Zero, serviços públicos, causas de alagamento e mais."
      phase="Fase 12"
      icon={Lightbulb}
    />
  );
}

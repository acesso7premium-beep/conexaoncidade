import type { Metadata } from "next";
import { Map } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Todas as cidades" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Todas as cidades"
      description="Cobertura hiperlocal da região metropolitana de São Paulo."
      phase="Fase 6"
      icon={Map}
    />
  );
}

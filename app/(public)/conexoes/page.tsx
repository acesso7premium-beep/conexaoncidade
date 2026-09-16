import type { Metadata } from "next";
import { Share2 } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Conexões" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Conexões"
      description="Canais, redes e produtos do Portal Conexão na Cidade."
      phase="Fase 8"
      icon={Share2}
    />
  );
}

import type { Metadata } from "next";
import { Radio } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Conexão Agora" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Conexão Agora"
      description="Atualizações ao vivo, minuto a minuto, da sua cidade e região."
      phase="Fase 4"
      icon={Radio}
    />
  );
}

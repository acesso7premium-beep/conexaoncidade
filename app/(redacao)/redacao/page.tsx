import type { Metadata } from "next";
import { PenSquare } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Redação Conexão" };

/** CMS Redação Conexão — dashboard, workflow editorial e Radar (Fases 8/9). */
export default function Page() {
  return (
    <PagePlaceholder
      title="Redação Conexão"
      description="CMS editorial próprio: Dashboard, Notícias, Pautas, Fontes, Radar, Agenda, Serviços, Empregos, Vídeos, Web Stories, Autores, Mídia, Publicidade, Analytics e Configurações."
      phase="Fase 8"
      icon={PenSquare}
    />
  );
}

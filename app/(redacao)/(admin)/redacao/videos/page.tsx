import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Vídeos");

export const dynamic = "force-dynamic";

/** Vídeos — módulo do CMS implementado na Fase 12. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Vídeos"
      phase="Fase 12"
      description="Conexão TV: ao vivo, reportagens, entrevistas, Conexão Explica, coberturas, programas e vídeos curtos."
    />
  );
}

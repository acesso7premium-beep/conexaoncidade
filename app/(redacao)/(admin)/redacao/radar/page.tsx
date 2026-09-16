import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Radar Conexão");

export const dynamic = "force-dynamic";

/** Radar Conexão — módulo do CMS implementado na Fase 9. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Radar Conexão"
      phase="Fase 9"
      description="Monitoramento de fontes (RSS, Atom, HTML e API) com detecção de novas publicações e inbox ANALISAR/IMPORTAR/IGNORAR — nunca publica automaticamente."
    />
  );
}

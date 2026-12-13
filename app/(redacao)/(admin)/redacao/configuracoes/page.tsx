import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Configurações");

export const dynamic = "force-dynamic";

/** Configurações — módulo do CMS implementado na Fase 8+. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Configurações"
      phase="Fase 8+"
      description="Menu editorial, atalhos, preferências do portal e status dos serviços."
    />
  );
}

import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Serviços");

export const dynamic = "force-dynamic";

/** Serviços — módulo do CMS implementado na Fase 11. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Serviços"
      phase="Fase 11"
      description="Serviços cadastráveis que alimentam a seção Serviços para você."
    />
  );
}

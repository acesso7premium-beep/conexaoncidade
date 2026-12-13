import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Pautas");

export const dynamic = "force-dynamic";

/** Pautas — módulo do CMS implementado na Fase 8+. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Pautas"
      phase="Fase 8+"
      description="Planejamento de pautas da redação: sugestões, apuração e distribuição por repórter."
    />
  );
}

import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Empregos");

export const dynamic = "force-dynamic";

/** Empregos — módulo do CMS implementado na Fase 11. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Empregos"
      phase="Fase 11"
      description="Vagas estruturadas: empresa, cargo, cidade, salário, tipo, modalidade, requisitos, prazo e fonte."
    />
  );
}

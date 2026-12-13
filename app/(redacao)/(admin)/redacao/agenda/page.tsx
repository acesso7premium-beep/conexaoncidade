import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Agenda");

export const dynamic = "force-dynamic";

/** Agenda — módulo do CMS implementado na Fase 11. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Agenda"
      phase="Fase 11"
      description="Cadastro da Agenda da semana: nome, descrição, data, horários, cidade, local, categoria, preço e organizador."
    />
  );
}

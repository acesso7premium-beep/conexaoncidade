import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Web Stories");

export const dynamic = "force-dynamic";

/** Web Stories — módulo do CMS implementado na Fase 12. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Web Stories"
      phase="Fase 12"
      description="Histórias derivadas das matérias com revisão editorial antes da publicação."
    />
  );
}

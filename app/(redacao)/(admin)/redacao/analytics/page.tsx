import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Analytics");

export const dynamic = "force-dynamic";

/** Analytics — módulo do CMS implementado na Fase 15. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Analytics"
      phase="Fase 15"
      description="Métricas editoriais por matéria e por portal, com respeito à privacidade (LGPD)."
    />
  );
}

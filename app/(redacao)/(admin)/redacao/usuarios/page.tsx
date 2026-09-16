import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Usuários");

export const dynamic = "force-dynamic";

/** Usuários — módulo do CMS implementado na Fase 10. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Usuários"
      phase="Fase 10"
      description="Gestão de usuários e perfis (RBAC) da Redação e do Conexão ID."
    />
  );
}

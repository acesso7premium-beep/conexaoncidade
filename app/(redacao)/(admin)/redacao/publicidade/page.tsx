import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Publicidade");

export const dynamic = "force-dynamic";

/** Publicidade — módulo do CMS implementado na Fase 14. */
export default function Page() {
  return (
    <ModulePlaceholder
      module="Publicidade"
      phase="Fase 14"
      description="Conexão Ads: banners, cards patrocinados, native e segmentação por cidade, categoria e dispositivo — sempre identificada."
    />
  );
}

import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Integrações — Conexão Ads");
export const dynamic = "force-dynamic";

export default function Page() {
  return <ModulePlaceholder module="Integrações" phase="Conexão Ads" description="Google Ad Manager e mídia programática — BLOQUEADO POR CREDENCIAL (seções 65/66)." />;
}

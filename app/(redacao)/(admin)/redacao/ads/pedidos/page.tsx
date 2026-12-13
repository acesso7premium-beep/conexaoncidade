import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Pedidos — Conexão Ads");
export const dynamic = "force-dynamic";

export default function Page() {
  return <ModulePlaceholder module="Pedidos" phase="Conexão Ads" description="Inventário comercial e calendário de disponibilidade (seção 42)." />;
}

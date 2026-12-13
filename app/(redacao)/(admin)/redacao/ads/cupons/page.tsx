import { ModulePlaceholder, moduleMetadata } from "@/components/admin/module-placeholder";

export const metadata = moduleMetadata("Cupons — Conexão Ads");
export const dynamic = "force-dynamic";

export default function Page() {
  return <ModulePlaceholder module="Cupons" phase="Conexão Ads" description="Cupons e descontos comerciais (seção 61)." />;
}

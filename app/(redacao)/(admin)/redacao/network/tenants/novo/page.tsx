import type { Metadata } from "next";
import Link from "next/link";
import { TenantForm } from "@/components/network/tenant-form";
import { listTerritories } from "@/lib/network/central";

export const metadata: Metadata = { title: "Novo tenant — Central Conexão Network" };

export default async function NovoTenantPage() {
  const territories = await listTerritories();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Novo tenant</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Cadastro em <strong>homologação</strong> — sem efeito no site público até operação autorizada.
        </p>
      </header>
      <TenantForm territories={territories.map((t) => ({ id: t.id, name: t.name, ibgeCode: t.ibgeCode }))} />
      <Link href="/redacao/network/tenants" className="text-sm font-bold text-ink underline">
        ← Voltar para tenants
      </Link>
    </div>
  );
}
